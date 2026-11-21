/**
 * Runs the embedding and reranking models. Mirrors tools/ask/onnx_models.py: same tokenizer file,
 * same truncation rules, same pooling. ONNX Runtime is passed in, so the browser (WebAssembly build)
 * and the Node tests share this code.
 */
import { Tokenizer } from '@huggingface/tokenizers';
import type * as Ort from 'onnxruntime-web';

type OrtModule = Pick<typeof Ort, 'InferenceSession' | 'Tensor'>;

export type ModelFiles = {
  model: ArrayBuffer | Uint8Array;
  tokenizer: object;
  tokenizerConfig: object;
  /** Weights kept beside model.onnx. `path` is the file name the graph refers to. */
  externalData?: { path: string; data: ArrayBuffer | Uint8Array };
};

type Encoded = { ids: number[]; typeIds: number[] };

/** Keep the first maxTokens - 1 tokens and the final special token (e.g. [SEP]). */
export function truncateSingle(e: Encoded, maxTokens: number): Encoded {
  if (e.ids.length <= maxTokens) return e;
  return {
    ids: [...e.ids.slice(0, maxTokens - 1), e.ids[e.ids.length - 1]!],
    typeIds: [...e.typeIds.slice(0, maxTokens - 1), e.typeIds[e.typeIds.length - 1]!],
  };
}

class Model {
  private constructor(
    private ort: OrtModule,
    private session: Ort.InferenceSession,
    readonly tokenizer: Tokenizer,
  ) {}

  static async load(ort: OrtModule, files: ModelFiles): Promise<Model> {
    const asBytes = (b: ArrayBuffer | Uint8Array) =>
      b instanceof Uint8Array ? b : new Uint8Array(b);
    const ext = files.externalData;
    const session = await ort.InferenceSession.create(asBytes(files.model), {
      graphOptimizationLevel: 'all',
      ...(ext ? { externalData: [{ path: ext.path, data: asBytes(ext.data) }] } : {}),
    });
    return new Model(ort, session, new Tokenizer(files.tokenizer, files.tokenizerConfig));
  }

  encode(text: string, pair?: string): Encoded {
    const enc = this.tokenizer.encode(text, {
      text_pair: pair ?? null,
      return_token_type_ids: true,
    });
    const ids = Array.from(enc.ids, Number);
    const typeIds = enc.token_type_ids ? Array.from(enc.token_type_ids, Number) : ids.map(() => 0);
    return { ids, typeIds };
  }

  /** Runs one unpadded sequence; returns the named output (or the first one): data and shape. */
  async run(e: Encoded, output?: string): Promise<{ data: Float32Array; dims: readonly number[] }> {
    const n = e.ids.length;
    const tensor = (v: number[]) =>
      new this.ort.Tensor('int64', BigInt64Array.from(v, BigInt), [1, n]);
    const feeds: Record<string, Ort.Tensor> = {};
    const names = new Set(this.session.inputNames);
    if (names.has('input_ids')) feeds.input_ids = tensor(e.ids);
    if (names.has('attention_mask')) feeds.attention_mask = tensor(e.ids.map(() => 1));
    if (names.has('token_type_ids')) feeds.token_type_ids = tensor(e.typeIds);
    const out = await this.session.run(feeds);
    const name = output ?? this.session.outputNames[0]!;
    const result = out[name];
    if (!result) throw new Error(`The model has no output named "${name}"`);
    return { data: result.data as Float32Array, dims: result.dims };
  }
}

/**
 * "cls" or "mean": pool the token vectors here. "model": the model pools itself and returns a
 * finished `sentence_embedding` output (e.g. when it has an extra layer after pooling).
 */
export type EmbedderConfig = {
  pooling: 'cls' | 'mean' | 'model';
  queryPrefix: string;
  maxTokens: number;
};

export class Embedder {
  private constructor(
    private model: Model,
    readonly config: EmbedderConfig,
  ) {}

  static async load(ort: OrtModule, files: ModelFiles, config: EmbedderConfig) {
    return new Embedder(await Model.load(ort, files), config);
  }

  queryIds(question: string): number[] {
    return this.encodeIds(this.config.queryPrefix + question).ids;
  }

  private encodeIds(text: string): Encoded {
    return truncateSingle(this.model.encode(text), this.config.maxTokens);
  }

  /** Unit-length vector for one text. */
  async embed(text: string): Promise<Float32Array> {
    const own = this.config.pooling === 'model';
    const { data, dims } = await this.model.run(
      this.encodeIds(text),
      own ? 'sentence_embedding' : undefined,
    );
    const dim = dims[dims.length - 1]!;
    const tokens = own ? 1 : dims[1]!;
    const out = new Float32Array(dim);
    if (own || this.config.pooling === 'cls') out.set(data.subarray(0, dim));
    else {
      for (let t = 0; t < tokens; t++) for (let j = 0; j < dim; j++) out[j]! += data[t * dim + j]!;
      for (let j = 0; j < dim; j++) out[j]! /= tokens;
    }
    let norm = 0;
    for (const v of out) norm += v * v;
    norm = Math.max(Math.sqrt(norm), 1e-12);
    for (let j = 0; j < dim; j++) out[j]! /= norm;
    return out;
  }

  embedQuery(question: string): Promise<Float32Array> {
    return this.embed(this.config.queryPrefix + question);
  }
}

export class Reranker {
  private constructor(
    private model: Model,
    private maxTokens: number,
  ) {}

  static async load(ort: OrtModule, files: ModelFiles, maxTokens: number) {
    return new Reranker(await Model.load(ort, files), maxTokens);
  }

  /** Question + passage; if too long, drop the passage's last tenth of words until it fits. */
  private encodePair(query: string, passage: string): Encoded {
    let words = passage.split(/\s+/).filter(Boolean);
    for (;;) {
      const e = this.model.encode(query, words.join(' '));
      if (e.ids.length <= this.maxTokens || words.length <= 1) return e;
      words = words.slice(0, words.length - Math.max(1, Math.floor(words.length / 10)));
    }
  }

  pairIds(query: string, passage: string): number[] {
    return this.encodePair(query, passage).ids;
  }

  async score(query: string, passages: string[]): Promise<number[]> {
    const scores: number[] = [];
    for (const passage of passages) {
      const { data } = await this.model.run(this.encodePair(query, passage));
      scores.push(data[0]!);
    }
    return scores;
  }
}

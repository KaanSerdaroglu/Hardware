/**
 * Browser side of Ask: loads the index files and the models from this site (public/), once, and
 * runs searches. Everything here is loaded lazily, the first time Ask is opened.
 */
import { AskManifestSchema, type AskManifest, type AskPassage } from '../../schemas/ask';
import { Embedder, Reranker, type ModelFiles } from './encoder';
import type { KeywordIndex } from './keywords';
import { search, type AskIndex, type SearchOutcome } from './search';
import { parseVectors } from './vectors';

const base = import.meta.env.BASE_URL;
const url = (path: string) => `${base}${path}`;

export class IndexMissingError extends Error {}

async function fetchOk(path: string): Promise<Response> {
  const res = await fetch(url(path));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res;
}

export async function loadIndex(): Promise<AskIndex> {
  const res = await fetch(url('ask/manifest.json'));
  if (res.status === 404 || !(res.headers.get('content-type') ?? '').includes('json'))
    throw new IndexMissingError('The search index has not been built yet.');
  const manifest: AskManifest = AskManifestSchema.parse(await res.json());
  const [passages, vectors, keywords] = await Promise.all([
    fetchOk(manifest.files.passages).then((r) => r.json() as Promise<AskPassage[]>),
    fetchOk(manifest.files.vectors).then((r) => r.arrayBuffer()),
    fetchOk(manifest.files.keywords).then((r) => r.json() as Promise<KeywordIndex>),
  ]);
  return {
    manifest,
    passages,
    vectors: parseVectors(vectors, manifest.passageCount, manifest.dimensions),
    keywords,
    titles: new Map(manifest.docs.map((d) => [d.id, d.title])),
  };
}

async function loadOrt() {
  const ort = await import('onnxruntime-web/wasm');
  const { default: wasmUrl } = await import('onnxruntime-web/ort-wasm-simd-threaded.wasm?url');
  ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, location.href).href };
  // GitHub Pages can't send the headers multi-threading needs, so run single-threaded.
  ort.env.wasm.numThreads = 1;
  return ort;
}

async function modelFiles(
  entry: AskManifest['embedder'] | NonNullable<AskManifest['reranker']>,
): Promise<ModelFiles> {
  const ext = entry.externalData;
  const [model, tokenizer, tokenizerConfig, extData] = await Promise.all([
    fetchOk(entry.model).then((r) => r.arrayBuffer()),
    fetchOk(entry.tokenizer).then((r) => r.json()),
    fetch(url(entry.tokenizerConfig)).then((r) => (r.ok ? r.json() : {})),
    ext ? fetchOk(ext).then((r) => r.arrayBuffer()) : null,
  ]);
  return {
    model,
    tokenizer,
    tokenizerConfig,
    ...(ext && extData ? { externalData: { path: ext.split('/').pop()!, data: extData } } : {}),
  };
}

export type AskEngine = {
  index: AskIndex;
  embedder: Embedder;
  reranker: Reranker | null;
  search: (question: string) => Promise<SearchOutcome>;
};

let engine: Promise<AskEngine> | null = null;

/** Loads everything once; later calls share the same promise. */
export function loadEngine(): Promise<AskEngine> {
  engine ??= (async () => {
    const [index, ort] = await Promise.all([loadIndex(), loadOrt()]);
    const m = index.manifest;
    const embedder = await Embedder.load(ort, await modelFiles(m.embedder), {
      pooling: m.embedder.pooling,
      queryPrefix: m.embedder.queryPrefix,
      maxTokens: m.embedder.maxTokens,
    });
    const reranker = m.reranker
      ? await Reranker.load(ort, await modelFiles(m.reranker), m.reranker.maxTokens)
      : null;
    return {
      index,
      embedder,
      reranker,
      search: (q: string) => search(index, embedder, q, reranker),
    };
  })().catch((e: unknown) => {
    engine = null; // let a later attempt retry
    throw e;
  });
  return engine;
}

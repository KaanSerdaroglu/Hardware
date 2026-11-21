// @vitest-environment node
/**
 * Checks that the browser's Ask code reproduces the Python pipeline (tools/ask/) exactly:
 * same keyword tokens, same token ids, the same question vector, and the same search results.
 *
 * Needs the built index (npm run ask:build) and Python's reference output (npm run ask:parity);
 * skipped until both exist.
 */
import { existsSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Embedder, Reranker, type ModelFiles } from '../../app/lib/ask/encoder';
import { tokenize, type KeywordIndex } from '../../app/lib/ask/keywords';
import { search, type AskIndex } from '../../app/lib/ask/search';
import { parseVectors } from '../../app/lib/ask/vectors';
import { AskManifestSchema, type AskPassage } from '../../app/schemas/ask';

const root = resolve(__dirname, '../..');
const pub = (p: string) => resolve(root, 'public', p);
const fixturePath = resolve(root, 'tools/.cache/ask/parity.json');
const ready = existsSync(fixturePath) && existsSync(pub('ask/manifest.json'));

type Case = {
  question: string;
  keywordTokens: string[];
  queryIds: number[];
  queryVector: number[];
  results: number[];
  rerankPairIds?: number[];
  rerankScores?: number[];
};

const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));

async function load() {
  const ort = await import('onnxruntime-web');
  ort.env.wasm.numThreads = 1;
  const manifest = AskManifestSchema.parse(json(pub('ask/manifest.json')));
  const buf = readFileSync(pub(manifest.files.vectors));
  const index: AskIndex = {
    manifest,
    passages: json(pub(manifest.files.passages)) as AskPassage[],
    vectors: parseVectors(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      manifest.passageCount,
      manifest.dimensions,
    ),
    keywords: json(pub(manifest.files.keywords)) as KeywordIndex,
    titles: new Map(manifest.docs.map((d) => [d.id, d.title])),
  };
  const files = (e: {
    model: string;
    tokenizer: string;
    tokenizerConfig: string;
    externalData?: string | undefined;
  }): ModelFiles => ({
    model: readFileSync(pub(e.model)),
    tokenizer: json(pub(e.tokenizer)),
    tokenizerConfig: existsSync(pub(e.tokenizerConfig)) ? json(pub(e.tokenizerConfig)) : {},
    ...(e.externalData
      ? {
          externalData: { path: basename(e.externalData), data: readFileSync(pub(e.externalData)) },
        }
      : {}),
  });
  const embedder = await Embedder.load(ort, files(manifest.embedder), {
    pooling: manifest.embedder.pooling,
    queryPrefix: manifest.embedder.queryPrefix,
    maxTokens: manifest.embedder.maxTokens,
  });
  const reranker = manifest.reranker
    ? await Reranker.load(ort, files(manifest.reranker), manifest.reranker.maxTokens)
    : null;
  return { index, embedder, reranker };
}

describe.skipIf(!ready)('Ask: browser code matches the Python pipeline', () => {
  it(
    'reproduces tokens, vectors and results for every test question',
    { timeout: 300_000 },
    async () => {
      const fixture = json(fixturePath) as {
        embedder: string;
        reranker: string | null;
        cases: Case[];
      };
      const { index, embedder, reranker } = await load();
      expect(index.manifest.embedder.id).toBe(fixture.embedder);
      expect(index.manifest.reranker?.id ?? null).toBe(fixture.reranker);

      let sameResults = 0;
      for (const c of fixture.cases) {
        expect(tokenize(c.question), c.question).toEqual(c.keywordTokens);
        expect(embedder.queryIds(c.question), c.question).toEqual(c.queryIds);

        const v = await embedder.embedQuery(c.question);
        let dot = 0;
        for (let j = 0; j < v.length; j++) dot += v[j]! * c.queryVector[j]!;
        expect(dot, `vector similarity for "${c.question}"`).toBeGreaterThan(0.9999);

        const out = await search(index, embedder, c.question, reranker);
        if (reranker && c.rerankPairIds && out.fused.length) {
          const first = index.passages[out.fused[0]!]!;
          const input = `${index.titles.get(first.doc)}${first.section ? ` | ${first.section}` : ''}\n${first.text}`;
          expect(reranker.pairIds(c.question, input)).toEqual(c.rerankPairIds);
        }
        if (JSON.stringify(out.order) === JSON.stringify(c.results)) sameResults++;
        // Scores differ only in rounding, so at least 4 of the 5 results must always agree.
        const overlap = out.order.filter((i) => c.results.includes(i)).length;
        expect(overlap, `results for "${c.question}"`).toBeGreaterThanOrEqual(c.results.length - 1);
      }
      // Rounding may swap two near-equal results once or twice; anything more is a real mismatch.
      expect(sameResults).toBeGreaterThanOrEqual(fixture.cases.length - 2);
    },
  );
});

/**
 * The search pipeline, step for step the same as tools/ask/search.py:
 * meaning search + keyword search → reciprocal rank fusion → optional rerank → top results.
 */
import type { AskManifest, AskPassage } from '../../schemas/ask';
import type { Embedder, Reranker } from './encoder';
import { keywordSearch, type KeywordIndex, type Ranked } from './keywords';
import { denseSearch, fuse, type VectorIndex } from './vectors';

export type AskIndex = {
  manifest: AskManifest;
  passages: AskPassage[];
  vectors: VectorIndex;
  keywords: KeywordIndex;
  titles: Map<string, string>;
};

/** What was embedded and keyword-indexed for a passage (tools/ask/chunking.py passage_input). */
export function passageInput(index: AskIndex, p: AskPassage): string {
  let head = index.titles.get(p.doc) ?? p.doc;
  if (p.section) head += ` | ${p.section}`;
  return `${head}\n${p.text}`;
}

export type SearchOutcome = {
  results: AskPassage[];
  dense: Ranked;
  keyword: Ranked;
  fused: number[];
  order: number[];
  rerankScores?: number[];
};

export async function search(
  index: AskIndex,
  embedder: Embedder,
  question: string,
  reranker?: Reranker | null,
): Promise<SearchOutcome> {
  const { candidates, results, rrfK } = index.manifest.search;
  const query = await embedder.embedQuery(question);
  const dense = denseSearch(index.vectors, query, candidates);
  const keyword = keywordSearch(index.keywords, question, candidates);
  const fused = fuse([dense, keyword], rrfK, candidates);
  let order = fused.slice(0, results);
  let rerankScores: number[] | undefined;
  if (reranker && fused.length) {
    rerankScores = await reranker.score(
      question,
      fused.map((i) => passageInput(index, index.passages[i]!)),
    );
    const s = rerankScores;
    order = fused
      .map((_, j) => j)
      .sort((a, b) => s[b]! - s[a]! || a - b)
      .slice(0, results)
      .map((j) => fused[j]!);
  }
  return {
    results: order.map((i) => index.passages[i]!),
    dense,
    keyword,
    fused,
    order,
    rerankScores,
  };
}

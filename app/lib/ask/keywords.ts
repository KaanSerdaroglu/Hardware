/**
 * Keyword search (BM25). Mirrors tools/ask/keywords.py exactly; the parity test compares them.
 * Tokens are runs of ASCII letters and digits after lower-casing ("OCR1A" → "ocr1a").
 */

const TOKEN = /[a-z0-9]+/g;

const STOPWORDS = new Set(
  `a an and are as at be been but by can could do does for from had has have how i if in into
  is it its of on or so than that the their then there these this those to was were what when
  where which while who why will with would you your`.split(/\s+/),
);

export function tokenize(text: string): string[] {
  const words = text.normalize('NFKC').toLowerCase().match(TOKEN) ?? [];
  return words.filter((t) => !STOPWORDS.has(t) && (t.length > 1 || /^\d$/.test(t)));
}

/** As written by tools/ask/build.py: term → flat [passage, frequency, passage, frequency, …]. */
export type KeywordIndex = {
  k1: number;
  b: number;
  count: number;
  avgLength: number;
  lengths: number[];
  terms: Record<string, number[]>;
};

export type Ranked = [index: number, score: number][];

export function keywordSearch(index: KeywordIndex, query: string, limit: number): Ranked {
  const { count: n, k1, b, avgLength: avg, lengths } = index;
  const scores = new Map<number, number>();
  for (const term of new Set(tokenize(query))) {
    const flat = Object.hasOwn(index.terms, term) ? index.terms[term]! : undefined;
    if (!flat?.length) continue;
    const df = flat.length / 2;
    const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
    for (let j = 0; j < flat.length; j += 2) {
      const p = flat[j]!;
      const tf = flat[j + 1]!;
      const norm = (tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * lengths[p]!) / avg));
      scores.set(p, (scores.get(p) ?? 0) + idf * norm);
    }
  }
  return [...scores.entries()].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, limit);
}

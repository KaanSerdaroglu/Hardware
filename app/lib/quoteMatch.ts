/**
 * Normalises text for quote matching: letters and digits only, lower case. PDF text runs split
 * words, lines and hyphenation unpredictably. Shared with the content checker.
 */
export const keep = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Indexes of the text runs (as PDF.js lays them out on a page) that together contain `quote`.
 * Every occurrence is returned, so a short label repeated on a drawing is marked each time.
 */
export function findQuoteSpans(runs: string[], quote: string): number[] {
  const target = keep(quote);
  if (!target) return [];
  let text = '';
  const owner: number[] = [];
  runs.forEach((run, i) => {
    const k = keep(run);
    text += k;
    for (let j = 0; j < k.length; j++) owner.push(i);
  });
  const hits = new Set<number>();
  for (let at = text.indexOf(target); at >= 0; at = text.indexOf(target, at + 1)) {
    for (let j = at; j < at + target.length; j++) hits.add(owner[j]!);
  }
  return [...hits].sort((a, b) => a - b);
}

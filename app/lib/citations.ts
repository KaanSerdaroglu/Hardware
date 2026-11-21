/**
 * Card bodies are plain paragraphs separated by blank lines. Each paragraph ends with one or more
 * citation markers such as [1] or [1, 3], numbered from 1 in the order of the card's
 * `citations` list. `npm run check:content` requires a marker in every paragraph.
 */

/** A run of text, or a reference to citations (1-based numbers). */
export type BodyPiece = { text: string } | { cites: number[] };

const MARKER = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

export function paragraphsOf(body: string): string[] {
  return body
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);
}

/** Keeps a number on the same line as its unit: "5 V", "16 MHz", "1 kΩ", "100 nF". */
// `\b` is ASCII-only in JavaScript, so the end of the unit is checked with \p{L}/\p{N}.
const NUMBER_UNIT = /(\d) (?=(?:[kMmµnp]?(?:V|A|Hz|Ω|F|H|B)|KB|mm|ms|ns)(?![\p{L}\p{N}]))/gu;
export const keepUnits = (text: string) => text.replace(NUMBER_UNIT, '$1\u00a0');

/** Splits a paragraph into text and citation markers. */
export function piecesOf(paragraph: string): BodyPiece[] {
  const out: BodyPiece[] = [];
  let last = 0;
  for (const m of paragraph.matchAll(MARKER)) {
    const at = m.index ?? 0;
    // Drop the space before a marker so it sits against the word it supports.
    if (at > last) out.push({ text: paragraph.slice(last, at).replace(/\s+$/, '') });
    out.push({ cites: m[1]!.split(',').map((n) => Number(n.trim())) });
    last = at + m[0].length;
  }
  if (last < paragraph.length) out.push({ text: paragraph.slice(last) });
  return out;
}

/** Every citation number used in a paragraph. */
export function citesIn(paragraph: string): number[] {
  return piecesOf(paragraph).flatMap((p) => ('cites' in p ? p.cites : []));
}

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { keep } from '../../app/lib/quoteMatch';
import type { DatasheetDoc } from '../../app/schemas';

/** Where a datasheet's PDF lives on disk: public/ when hosted, tools/sources otherwise. */
export const localDatasheetPath = (doc: DatasheetDoc, repoRoot = '.') =>
  doc.file
    ? join(repoRoot, 'public', doc.file)
    : join(repoRoot, 'tools', 'sources', 'datasheets', `${doc.id}.pdf`);

/** Extracted per-page text, written by tools/extract-datasheets.ts. */
export const datasheetCachePath = (id: string, repoRoot = '.') =>
  join(repoRoot, 'tools', '.cache', 'datasheets', `${id}.json`);

export type DatasheetText = { id: string; sha256: string; pages: string[] };

export function readDatasheetText(id: string, repoRoot = '.'): DatasheetText | undefined {
  const path = datasheetCachePath(id, repoRoot);
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as DatasheetText) : undefined;
}

/** True when `quote` appears on page `page` (1-based) of the extracted text. */
export function quoteOnPage(text: DatasheetText, page: number, quote: string): boolean {
  const p = text.pages[page - 1];
  return p !== undefined && keep(p).includes(keep(quote));
}

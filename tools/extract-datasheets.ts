/**
 * Extracts the text of every datasheet page, so citations can be found and checked.
 *
 *   npm run extract:datasheets
 *
 * Input:  the PDFs listed in content/datasheets/registry.json. Hosted ones are read from
 *         public/<file>; link-only ones from tools/sources/datasheets/<id>.pdf (kept out of git,
 *         see tools/sources/datasheets/SOURCE.md). Missing link-only PDFs are skipped.
 * Output: tools/.cache/datasheets/<id>.json  ({ id, sha256, pages: string[] }, page 1 first)
 *
 * The cache is not committed. When it exists, `npm run check:content` also checks that every
 * citation quote really appears on the cited page.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { DatasheetRegistrySchema } from '../app/schemas';
import { datasheetCachePath, localDatasheetPath } from './lib/datasheet-text';

const REGISTRY = 'content/datasheets/registry.json';
/** pdf.js needs its bundled font data to read text drawn in the 14 standard PDF fonts. */
const STANDARD_FONTS =
  join(
    dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')),
    'standard_fonts',
  ) + '/';

type TextItem = { str: string; hasEOL?: boolean };

async function pageTexts(data: Uint8Array): Promise<string[]> {
  const task = getDocument({
    data,
    standardFontDataUrl: STANDARD_FONTS,
    useSystemFonts: false,
  });
  const pdf = await task.promise;
  const pages: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    pages.push(
      (content.items as TextItem[])
        .map((item) => item.str + (item.hasEOL ? '\n' : ''))
        .join('')
        .replace(/[ \t]+\n/g, '\n')
        .trim(),
    );
    page.cleanup();
  }
  await task.destroy();
  return pages;
}

async function main() {
  const registry = DatasheetRegistrySchema.parse(JSON.parse(readFileSync(REGISTRY, 'utf8')));
  let failed = false;
  for (const doc of registry) {
    const path = localDatasheetPath(doc);
    if (!existsSync(path)) {
      console.warn(`${doc.id}: no local copy at ${path}, skipped`);
      continue;
    }
    const bytes = readFileSync(path);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const pages = await pageTexts(new Uint8Array(bytes));
    const problems: string[] = [];
    if (doc.sha256 && doc.sha256 !== sha256) problems.push(`SHA-256 is ${sha256}`);
    if (pages.length !== doc.pages) problems.push(`has ${pages.length} pages`);
    if (doc.revision && !pages.some((p) => p.includes(doc.revision!)))
      problems.push(`revision "${doc.revision}" is not printed in the PDF`);
    if (problems.length) {
      failed = true;
      console.error(`${doc.id}: registry does not match the PDF: ${problems.join('; ')}`);
    }
    const out = resolve(datasheetCachePath(doc.id));
    mkdirSync(join(out, '..'), { recursive: true });
    writeFileSync(out, JSON.stringify({ id: doc.id, sha256, pages }) + '\n');
    console.log(`${doc.id}: ${pages.length} pages → ${datasheetCachePath(doc.id)}`);
  }
  if (failed) process.exit(1);
}

await main();

/**
 * Draws the installable app's icons from public/favicon.svg with the Chromium Playwright already
 * uses (no image library needed): the chip centred on the app's paper colour, with the padding a
 * maskable icon needs (its safe zone is the middle 80 %), at 192 and 512 pixels.
 *
 *   npm run build:icons
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const root = resolve(import.meta.dirname, '..');
const svg = readFileSync(join(root, 'public', 'favicon.svg'), 'utf8');
/** --paper in app/styles.css (light). */
const PAPER = '#e9ece6';
const out = join(root, 'public', 'icons');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
try {
  for (const size of [192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<!doctype html><html><body style="margin:0;background:${PAPER};display:grid;place-items:center;width:${size}px;height:${size}px">` +
        `<div style="width:${Math.round(size * 0.62)}px;height:${Math.round(size * 0.62)}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body></html>`,
    );
    writeFileSync(join(out, `icon-${size}.png`), await page.screenshot({ type: 'png' }));
    await page.close();
  }
} finally {
  await browser.close();
}
console.log('Wrote public/icons/icon-192.png and icon-512.png.');

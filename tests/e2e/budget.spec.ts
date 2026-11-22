import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

/**
 * Loading budget for release 1: what each page transfers (compressed, fonts included) once it has
 * settled. About 10 % above the sizes at release, so growth gets noticed.
 */
const BUDGET_KB: Record<string, number> = {
  '/': 250,
  '/mcu/chip/atmega328p': 300,
  '/mcu': 650,
  // The Pico's 3D board comes from Raspberry Pi's model (public/models/raspberry-pi-pico.glb).
  '/pico': 700,
  // Yosys (about 16 MB) loads in its worker after the page, so it is not counted here.
  '/logic?module=counter': 650,
  '/logic?lesson=pwm': 650,
};

for (const [path, kb] of Object.entries(BUDGET_KB)) {
  test(`${path} transfers at most ${kb} KB`, async ({ page, context }) => {
    await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    let bytes = 0;
    cdp.on('Network.loadingFinished', (e) => {
      bytes += e.encodedDataLength;
    });
    await page.goto(`/#${path}`, { waitUntil: 'load' });
    await page.waitForTimeout(path.startsWith('/logic') ? 8000 : 3000);
    expect(Math.round(bytes / 1024), `${path} transferred`).toBeLessThanOrEqual(kb);
  });
}

// The in-browser compiler loads on the first compile, not with the page: its own budget, about
// 10 % above its size at release 3 (cc1plus is most of it).
const COMPILER_KB = 20 * 1024;

test(`the compiler transfers at most ${COMPILER_KB} KB on the first compile`, async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
  await page.goto('/#/mcu?sketch=blink');
  await expect(page.locator('.run-status')).toContainText('ms', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Code', exact: true }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  let bytes = 0;
  cdp.on('Network.loadingFinished', (e) => {
    bytes += e.encodedDataLength;
  });
  await page.getByRole('button', { name: 'Compile and run' }).click();
  await expect(page.getByRole('list', { name: 'Source of My sketch' })).toBeVisible({
    timeout: 120_000,
  });
  expect(Math.round(bytes / 1024), 'compiler transferred').toBeLessThanOrEqual(COMPILER_KB);
});

test('each demo program is at most 10 KB of flash', () => {
  const manifest = JSON.parse(readFileSync(resolve('content/sketches/manifest.json'), 'utf8')) as {
    sketches: { id: string; bytes: number }[];
  };
  for (const s of manifest.sketches) expect(s.bytes, s.id).toBeLessThanOrEqual(10 * 1024);
});

import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

test('Phase 1 report shows working circuits, faults and sampled UART', async ({
  page,
}, testInfo) => {
  execFileSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'tools/check-circuit.ts'], {
    cwd: process.cwd(),
  });
  const errors: string[] = [];
  const externalRequests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) externalRequests.push(request.url());
  });
  await page.goto(pathToFileURL(resolve('public/generated/circuit-feasibility.html')).href);
  await expect(page.locator('#suite-status')).toContainText('All checks passed');
  await expect(page.getByRole('heading', { name: 'Voltage divider', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'LED with series resistor', exact: true }).click();
  await expect(page.locator('#detail')).toContainText('0.002970');
  await page.getByRole('button', { name: 'Floating input', exact: true }).click();
  await expect(page.locator('#detail')).toContainText('no valid measurements');
  await expect(page.locator('.issue')).toContainText('Hint:');
  await page.getByRole('button', { name: 'LED exceeds test limit', exact: true }).click();
  await expect(page.locator('.issue')).toContainText('overcurrent');
  await expect(page.locator('.issue')).toContainText('Increase series resistance');
  await page.screenshot({ path: testInfo.outputPath('diagnostic.png'), fullPage: true });
  await page.getByRole('button', { name: 'UART wiring: working', exact: true }).click();
  await expect(
    page.getByRole('img', { name: 'UART line waveform with receiver sample points' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'UART wiring: wire', exact: true }).click();
  await expect(page.locator('.issue')).toContainText('TX-to-RX wire');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Floating input', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  expect(externalRequests).toEqual([]);
});

import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { openCircuitTool } from './helpers/circuit';

const distance = (page: Page) =>
  page.evaluate(() => {
    const scene = window.__circuitScene!;
    const target = scene.cameraTarget();
    return Math.hypot(...scene.cameraPosition().map((v, i) => v - target[i]!));
  });
async function open(page: Page) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#/circuits');
  await page.waitForFunction(() => window.__circuitScene?.ready());
  await page.getByRole('button', { name: 'Top view', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__circuitScene!.cameraDirection()[1]))
    .toBeLessThan(-0.999);
}
async function wheel(
  page: Page,
  deltaY: number,
  options: { ctrlKey?: boolean; deltaMode?: number } = {},
) {
  const canvas = page.locator('.circuit-stage canvas');
  const box = (await canvas.boundingBox())!;
  await canvas.dispatchEvent('wheel', {
    deltaY,
    clientX: box.x + box.width * 0.7,
    clientY: box.y + box.height * 0.5,
    ...options,
  });
}

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`wheel zoom is gentle, pointer-centered and consistent with trackpad pinch (${reducedMotion})`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await open(page);
    // Let the explicit Top transition finish before measuring relative wheel movement.
    const original = await distance(page);
    const target = await page.evaluate(() => window.__circuitScene!.cameraTarget());
    await wheel(page, -100);
    await expect
      .poll(async () => (await distance(page)) / original)
      .toBeCloseTo(Math.exp(-0.05), 2);
    expect(await page.evaluate(() => window.__circuitScene!.cameraTarget())).not.toEqual(target);
    const zoomed = await distance(page);
    await wheel(page, -100, { ctrlKey: true });
    await expect.poll(async () => (await distance(page)) / zoomed).toBeCloseTo(Math.exp(-0.05), 2);
    expect(await page.evaluate(() => window.__circuitScene!.cameraZoom())).toBe(1);
  });
}

test('large wheel deltas are capped, line deltas agree with pixels, and zoom stays bounded', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const original = await distance(page);
  await wheel(page, -10000);
  await expect.poll(async () => (await distance(page)) / original).toBeCloseTo(Math.exp(-0.06), 4);
  const capped = await distance(page);
  await wheel(page, 3, { deltaMode: 1 });
  await expect
    .poll(async () => (await distance(page)) / capped)
    .toBeCloseTo(Math.exp(48 * 0.0005), 4);
  await page.locator('.circuit-stage canvas').evaluate((canvas) => {
    const rect = canvas.getBoundingClientRect();
    for (let i = 0; i < 250; i++)
      canvas.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: -10000,
          clientX: rect.x + rect.width / 2,
          clientY: rect.y + rect.height / 2,
          cancelable: true,
        }),
      );
  });
  await expect.poll(() => distance(page)).toBeCloseTo(12, 4);
  await page.getByRole('button', { name: 'Fit circuit', exact: true }).click();
  await expect.poll(() => distance(page)).toBeGreaterThan(100);
  expect(await page.evaluate(() => window.__circuitScene!.cameraZoom())).toBe(1);
});

test('keyboard zoom reverses cleanly and resizing preserves the chosen view', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const original = await distance(page);
  await page.getByRole('button', { name: 'Zoom in', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await distance(page)) / original).toBeCloseTo(1 / 1.15, 4);
  await page.getByRole('button', { name: 'Zoom out', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => distance(page)).toBeCloseTo(original, 4);
  await wheel(page, -100);
  await expect.poll(() => distance(page)).toBeLessThan(original * 0.96);
  const position = await page.evaluate(() => window.__circuitScene!.cameraPosition());
  const target = await page.evaluate(() => window.__circuitScene!.cameraTarget());
  const oldWidth = (await page.locator('.circuit-stage canvas').boundingBox())!.width;
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect
    .poll(async () => (await page.locator('.circuit-stage canvas').boundingBox())!.width)
    .toBeLessThan(oldWidth);
  expect(await page.evaluate(() => window.__circuitScene!.cameraPosition())).toEqual(position);
  expect(await page.evaluate(() => window.__circuitScene!.cameraTarget())).toEqual(target);
  await page.getByRole('button', { name: 'Fit circuit', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__circuitScene!.cameraPosition()))
    .not.toEqual(position);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`desktop workspace keeps the assembly beside keyboard-accessible tools in ${colorScheme} mode`, async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await open(page);
    await page.getByRole('button', { name: 'Fit circuit', exact: true }).click();
    const stage = (await page.locator('.circuit-stage').boundingBox())!;
    const tools = (await page.getByRole('complementary', { name: 'Circuit tools' }).boundingBox())!;
    expect(tools.x).toBeGreaterThan(stage.x + stage.width);
    expect(stage.y + stage.height).toBeLessThan(1000);
    await expect(page.getByRole('button', { name: 'Run circuit', exact: true })).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Add component', exact: true })).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath(`circuit-desk-${colorScheme}.png`) });
    for (const title of [
      /^Wires/,
      /^Breadboard insertions/,
      'Inspect connections',
      'Saved program',
      'Your project',
    ]) {
      await openCircuitTool(page, title, true);
    }
    await expect(page.getByLabel('Project name', { exact: true })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

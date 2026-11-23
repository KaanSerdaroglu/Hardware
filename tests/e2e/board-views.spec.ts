import { expect, test, type Page } from '@playwright/test';

type Position = { x: number; y: number; z: number };
type SceneApi = {
  isBoardReady(): boolean;
  cameraPosition(): Position;
  cameraDirection(): [number, number, number];
};

const cameraPosition = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __hardwareExplorer?: SceneApi }).__hardwareExplorer?.cameraPosition(),
  );

const cameraDirection = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __hardwareExplorer: SceneApi }).__hardwareExplorer.cameraDirection(),
  );

for (const board of [
  { route: 'mcu', part: 'ATmega16U2 USB interface chip' },
  { route: 'pico', part: 'RP2040 microcontroller' },
]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`${board.route}: inspect the underside and restore the view (${colorScheme})`, async ({
      page,
    }, testInfo) => {
      await page.emulateMedia({
        colorScheme,
        reducedMotion: colorScheme === 'dark' ? 'reduce' : 'no-preference',
      });
      if (colorScheme === 'dark') await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
      await page.goto(`/#/${board.route}`);
      const canvas = page.locator('.viewport canvas');
      await expect(canvas).toBeVisible();
      await expect.poll(() => cameraPosition(page)).toBeTruthy();
      await page.waitForFunction(() =>
        (window as unknown as { __hardwareExplorer: SceneApi }).__hardwareExplorer.isBoardReady(),
      );
      const initial = (await cameraPosition(page))!;
      expect(initial.y).toBeGreaterThan(0);

      // The preset also makes the underside reachable without a pointer gesture.
      await page.getByRole('button', { name: 'Bottom view', exact: true }).focus();
      await page.keyboard.press('Enter');
      await expect.poll(async () => (await cameraPosition(page))!.y).toBeLessThan(-10);
      await expect.poll(async () => (await cameraDirection(page))[1]).toBeGreaterThan(0.999);
      await testInfo.attach('underside', {
        body: await page
          .locator('.viewport')
          .screenshot({ path: testInfo.outputPath('underside.png') }),
        contentType: 'image/png',
      });

      // Selecting a part must keep the viewing direction underneath the board.
      await page.getByRole('button', { name: 'Parts', exact: true }).click();
      await page
        .getByRole('complementary', { name: 'Parts on the board' })
        .getByRole('button', { name: new RegExp(board.part) })
        .click();
      await expect(page.getByRole('heading', { level: 2, name: board.part })).toBeVisible();
      await expect.poll(async () => (await cameraPosition(page))!.y).toBeLessThan(-10);
      // Escape closes the parts list, then the selection and its panel: the board is back to
      // the width it started at.
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('complementary', { name: 'Selected part' })).toHaveCount(0);

      await page.getByRole('button', { name: 'Top view', exact: true }).click();
      await expect.poll(async () => (await cameraPosition(page))!.y).toBeGreaterThan(10);
      await expect.poll(async () => (await cameraDirection(page))[1]).toBeLessThan(-0.999);

      await page.getByRole('button', { name: 'Angled view', exact: true }).click();
      await expect
        .poll(async () => Math.abs((await cameraPosition(page))!.y - initial.y))
        .toBeLessThan(0.1);
      await expect
        .poll(async () => Math.abs((await cameraPosition(page))!.z - initial.z))
        .toBeLessThan(0.1);

      // Drag through the board's horizon: presets alone must not bypass a restricted orbit.
      await canvas.scrollIntoViewIfNeeded();
      const bounds = (await canvas.boundingBox())!;
      const x = bounds.x + bounds.width * 0.1;
      await page.mouse.move(x, bounds.y + bounds.height * 0.7);
      await page.mouse.down();
      await page.mouse.move(x, bounds.y + bounds.height * 0.34, { steps: 15 });
      await page.mouse.up();
      await expect.poll(async () => (await cameraPosition(page))!.y).toBeLessThan(-10);

      await page.getByRole('button', { name: 'Angled view', exact: true }).click();
      await expect
        .poll(async () => Math.abs((await cameraPosition(page))!.y - initial.y))
        .toBeLessThan(0.1);
    });
  }
}

/** The camera's position once it has stopped moving. */
async function settled(page: Page) {
  let last = (await cameraPosition(page))!;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(150);
    const p = (await cameraPosition(page))!;
    if (Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) < 0.01) return p;
    last = p;
  }
  return last;
}

test('closing a part’s panel brings back the view from before it was picked', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
  await page.goto('/#/mcu');
  await expect.poll(() => cameraPosition(page)).toBeTruthy();
  await page.waitForFunction(() =>
    (window as unknown as { __hardwareExplorer: SceneApi }).__hardwareExplorer.isBoardReady(),
  );
  // A view of the learner's own: from the top.
  await page.getByRole('button', { name: 'Top view', exact: true }).click();
  await expect
    .poll(async () => (await cameraDirection(page))[1], { timeout: 10_000 })
    .toBeLessThan(-0.9999);
  const chosen = await settled(page);
  const away = async () => {
    const p = (await cameraPosition(page))!;
    return Math.hypot(p.x - chosen.x, p.y - chosen.y, p.z - chosen.z);
  };

  // Picking a part moves in on it; picking another keeps the view to come back to.
  await page.getByRole('button', { name: 'Parts', exact: true }).click();
  await page.getByRole('button', { name: /ATmega16U2 USB interface chip/ }).click();
  await expect.poll(away).toBeGreaterThan(5);
  await page.getByRole('button', { name: /16 MHz crystal/ }).click();
  await page.getByRole('button', { name: 'Close the parts list' }).click();

  await page.getByRole('button', { name: 'Close the panel' }).click();
  await expect.poll(away, { timeout: 5000 }).toBeLessThan(0.5);
});

test('a part opened from a link goes back to the angled view when cleared', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
  // The page opens on the angled view; a link then selects a part.
  await page.goto('/#/mcu');
  await page.waitForFunction(() =>
    (window as unknown as { __hardwareExplorer?: SceneApi }).__hardwareExplorer?.isBoardReady(),
  );
  const angled = (await cameraPosition(page))!;
  await page.goto('/#/mcu?part=resonator');
  await page.waitForTimeout(1000);
  await page.keyboard.press('Escape');
  await expect
    .poll(async () => {
      const p = (await cameraPosition(page))!;
      return Math.hypot(p.x - angled.x, p.y - angled.y, p.z - angled.z);
    })
    .toBeLessThan(0.5);
});

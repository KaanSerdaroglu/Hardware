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
      await page
        .getByRole('complementary', { name: 'Parts on the board' })
        .getByRole('button', { name: new RegExp(board.part) })
        .click();
      await expect(page.getByRole('heading', { level: 2, name: board.part })).toBeVisible();
      await expect.poll(async () => (await cameraPosition(page))!.y).toBeLessThan(-10);
      await page.keyboard.press('Escape');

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

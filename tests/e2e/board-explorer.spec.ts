import { expect, test } from '@playwright/test';

type Point = { x: number; y: number };
type Api = {
  screenPositionOf: (refdes: string) => Point | null;
  screenPositionOfPin: (pinId: string) => Point | null;
};

test.describe('board explorer', () => {
  test.beforeEach(async ({ page }) => {
    // A returning visitor: no welcome card.
    await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
    await page.goto('/#/mcu');
    await expect(page.locator('.viewport canvas')).toBeVisible();
    await page.waitForFunction(
      () =>
        'screenPositionOf' in
        ((window as unknown as { __hardwareExplorer?: Api }).__hardwareExplorer ?? {}),
    );
    // Let the scene settle before pointing at parts.
    await page.waitForTimeout(800);
  });

  test('selects a part from the list', async ({ page }) => {
    await page.getByRole('button', { name: 'Parts', exact: true }).click();
    await page.getByRole('button', { name: /ATmega16U2 USB interface chip/ }).click();
    await expect(
      page.getByRole('heading', { level: 2, name: 'ATmega16U2 USB interface chip' }),
    ).toBeVisible();
    await expect(page).toHaveURL(/part=atmega16u2/);
  });

  test('selects a part by clicking it on the 3D board', async ({ page }) => {
    const pos = await page.evaluate(() =>
      (window as unknown as { __hardwareExplorer: Api }).__hardwareExplorer.screenPositionOf('ZU4'),
    );
    expect(pos).not.toBeNull();
    await page.mouse.move(pos!.x, pos!.y);
    await expect(page.locator('.viewport-tip')).toContainText('ZU4');
    await page.mouse.click(pos!.x, pos!.y);
    await expect(
      page.getByRole('heading', { level: 2, name: 'ATmega328P microcontroller' }),
    ).toBeVisible();
    await page.keyboard.press('p');
    await expect(page.getByRole('button', { name: /ATmega328P microcontroller/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('Escape closes the parts list, then the selection', async ({ page }) => {
    await page.getByRole('button', { name: 'Parts', exact: true }).click();
    await page.getByRole('button', { name: /Reset button/ }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Reset button' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('complementary', { name: 'Parts on the board' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Parts', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('complementary', { name: 'Selected part' })).toHaveCount(0);
  });

  test('selects a single header pin on the 3D board', async ({ page }) => {
    const pos = await page.evaluate(() =>
      (window as unknown as { __hardwareExplorer: Api }).__hardwareExplorer.screenPositionOfPin(
        'IOH.6',
      ),
    );
    expect(pos).not.toBeNull();
    await page.mouse.move(pos!.x, pos!.y);
    await expect(page.locator('.viewport-tip')).toContainText('D13');
    await page.mouse.click(pos!.x, pos!.y);
    await expect(page.getByRole('heading', { level: 2, name: 'D13' })).toBeVisible();
    await expect(page).toHaveURL(/pin=IOH\.6/);
  });
});

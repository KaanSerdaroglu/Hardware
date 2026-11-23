import { expect, test } from '@playwright/test';

test.describe('lab layout', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
  });

  test('the code panel can be dragged taller, and remembers its height', async ({ page }) => {
    await page.goto('/#/mcu?sketch=blink');
    const strip = page.locator('.sim-strip');
    await expect(strip).toHaveClass(/size-mid/);
    const handle = page.getByRole('separator', { name: 'Code panel height' });
    const box = (await handle.boundingBox())!;
    const stage = (await page.locator('.lab-stage').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, stage.y + stage.height * 0.3, { steps: 8 });
    await page.mouse.up();
    await expect(strip).toHaveClass(/size-tall/);
    await page.reload();
    await expect(page.locator('.sim-strip')).toHaveClass(/size-tall/);
  });

  test('hidden, the code panel is a Code button that brings it back as it was', async ({
    page,
  }) => {
    await page.goto('/#/mcu?sketch=serial-hello');
    await page.getByRole('separator', { name: 'Code panel height' }).focus();
    await page.keyboard.press('ArrowUp');
    await page.getByRole('button', { name: 'Serial monitor' }).click();
    await page.getByRole('button', { name: 'Hide the code panel' }).click();
    // Nothing of the panel is left under the board but the Code button, at its bottom right.
    await expect(page.locator('.sim-strip')).toHaveCount(0);
    const code = page.getByRole('button', { name: 'Code', exact: true });
    await expect(code).toBeFocused();
    const button = (await code.boundingBox())!;
    const stage = (await page.locator('.lab-stage').boundingBox())!;
    expect(button.x + button.width).toBeGreaterThan(stage.x + stage.width - 40);
    expect(button.y + button.height).toBeGreaterThan(stage.y + stage.height - 40);
    await code.click();
    // Back at its last height, on the Code tab.
    await expect(page.locator('.sim-strip')).toHaveClass(/size-tall/);
    await expect(page.getByRole('button', { name: 'Code', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // The Parts button sits at the board's top left; the list opens over the board only.
    const parts = (await page.getByRole('button', { name: 'Parts', exact: true }).boundingBox())!;
    const board = (await page.locator('.lab-board').boundingBox())!;
    expect(parts.x - board.x).toBeLessThan(40);
    expect(parts.y - board.y).toBeLessThan(40);
    await page.getByRole('button', { name: 'Parts', exact: true }).click();
    const drawer = (await page
      .getByRole('complementary', { name: 'Parts on the board' })
      .boundingBox())!;
    expect(drawer.y).toBeGreaterThanOrEqual(board.y - 1);
  });

  test('a tour opens the code panel, and its end puts the height back', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('hardware-explorer:dock-size', 'closed'));
    await page.goto('/#/mcu?tour=blink&step=1');
    await expect(page.locator('.sim-strip')).toHaveClass(/size-mid/);
    await page.getByRole('button', { name: 'Exit the tour', exact: true }).click();
    await expect(page.locator('.sim-strip')).toHaveCount(0);
    await expect(page.locator('.code-reveal')).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Tours' })).toBeVisible();
  });

  test('on a phone the board fills the screen and panels close over it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/mcu?sketch=blink');
    await expect(page.locator('.viewport canvas')).toBeVisible();
    await expect(page.locator('.sim-strip')).toHaveCount(0);
    await expect(page.locator('.code-reveal')).toBeVisible();
    // Only Run/Pause, the time, Tours and ⋯ stay in the bar.
    await expect(page.locator('.run-sketch select')).toBeHidden();
    await page.getByRole('button', { name: 'More simulation controls' }).click();
    await expect(page.locator('.run-sketch select')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.run-sketch select')).toBeHidden();

    await page.getByRole('button', { name: 'Parts', exact: true }).click();
    await page.getByRole('button', { name: /Reset button/ }).click();
    // Picking a part closes the list and opens its card as a sheet.
    await expect(page.getByRole('complementary', { name: 'Parts on the board' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Reset button' })).toBeVisible();
    await page.getByRole('button', { name: 'Close the panel' }).click();
    await expect(page.getByRole('complementary', { name: 'Selected part' })).toHaveCount(0);

    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(390);
  });
});

test.describe('sources', () => {
  test('fold behind a Sources button in the lab, and stay open elsewhere', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
    await page.goto('/#/mcu?part=atmega328p');
    const sources = page.getByRole('complementary', { name: 'Selected part' }).getByRole('region', {
      name: 'Sources',
    });
    await expect(sources).toContainText('7');
    await expect(sources.getByRole('listitem')).toHaveCount(0);
    // A keyboard press opens it, like a click.
    await sources.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(sources.getByRole('listitem')).toHaveCount(7);

    // The logic lab keeps its lists open.
    await page.goto('/#/logic?lesson=pwm');
    const open = page.locator('.sources').first();
    await expect(open).toBeVisible({ timeout: 60_000 });
    await expect(open.locator('details')).toHaveCount(0);
  });
});

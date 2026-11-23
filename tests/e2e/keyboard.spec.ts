import { expect, test } from '@playwright/test';

test.describe('keyboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
  });

  test('the skip link is the first stop and jumps to the content', async ({ page }) => {
    await page.goto('/#/tours');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    // Focus moves to the content and the page stays where it was (the app routes on the hash).
    await expect(page.locator('main')).toBeFocused();
    await expect(page).toHaveURL(/#\/tours$/);
    await expect(page.getByRole('heading', { name: 'Tours and lessons' })).toBeVisible();
  });

  test('a tour can be driven from the keyboard alone', async ({ page }) => {
    await page.goto('/#/mcu?tour=blink&step=1');
    // A new step moves focus to its title, for keyboard and screen-reader users.
    await expect(page.getByRole('heading', { level: 2, name: 'The L LED' })).toBeFocused();
    const next = page.getByRole('button', { name: 'Next' });
    await expect(next).toBeEnabled({ timeout: 15_000 });
    // Tab from the title until Next has focus, then press Enter.
    for (let i = 0; i < 25 && !(await next.evaluate((el) => el === document.activeElement)); i++)
      await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 2, name: 'Pin 13 is PB5' })).toBeFocused();
  });

  test('the parts can be reached and picked from the keyboard', async ({ page }) => {
    await page.goto('/#/mcu');
    await expect(page.locator('.viewport canvas')).toBeVisible();
    // P opens the parts list and moves focus into it.
    await page.keyboard.press('p');
    const drawer = page.getByRole('complementary', { name: 'Parts on the board' });
    await expect(drawer).toBeFocused();
    const item = page.getByRole('button', { name: /Reset button/ });
    await item.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 2, name: 'Reset button' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('complementary', { name: 'Selected part' })).toHaveCount(0);
  });

  test('T opens the tours, ` hides and shows the code panel, typing is left alone', async ({
    page,
  }) => {
    await page.goto('/#/mcu?sketch=serial-hello');
    await expect(page.locator('.run-status')).toContainText('running');
    await page.keyboard.press('t');
    await expect(page.getByRole('heading', { level: 2, name: 'Tours of the Uno' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('complementary', { name: 'Tours' })).toHaveCount(0);

    const strip = page.locator('.sim-strip');
    await expect(strip).toHaveClass(/size-mid/);
    await page.keyboard.press('`');
    await expect(strip).toHaveCount(0);
    await expect(page.locator('.code-reveal')).toBeVisible();
    await page.keyboard.press('`');
    await expect(strip).toHaveClass(/size-mid/);
    // The handle resizes it from the keyboard too.
    await page.getByRole('separator', { name: 'Code panel height' }).focus();
    await page.keyboard.press('ArrowUp');
    await expect(strip).toHaveClass(/size-tall/);

    await page.getByRole('button', { name: 'Serial monitor' }).click();
    await page.getByLabel('Send to the sketch').fill('pt`');
    await expect(page.getByLabel('Send to the sketch')).toHaveValue('pt`');
    await expect(page.getByRole('complementary', { name: 'Tours' })).toHaveCount(0);
    await expect(page.getByRole('complementary', { name: 'Parts on the board' })).toHaveCount(0);
    await expect(strip).toHaveClass(/size-tall/);
  });
});

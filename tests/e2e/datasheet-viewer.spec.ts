import { expect, test } from '@playwright/test';

test.describe('datasheet viewer', () => {
  test('opens a cited schematic page and marks the quoted text', async ({ page }) => {
    await page.goto('/#/mcu?part=op-amp');
    await page
      .getByRole('button', { name: /^Source 1: Arduino UNO Rev3 schematic, page 1$/ })
      .click();

    const viewer = page.getByRole('dialog', { name: 'Arduino UNO Rev3 schematic' });
    await expect(viewer).toBeVisible();
    await expect(viewer.getByText('Page 1 of 2')).toBeVisible();
    await expect(viewer.locator('.pdf-page canvas')).toBeVisible();
    await expect(viewer.locator('.textLayer .quote-mark').first()).toBeAttached();

    await viewer.getByRole('button', { name: 'Next page' }).click();
    await expect(viewer.getByText('Page 2 of 2')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
    // Escape closed only the viewer; the part stays selected.
    await expect(page.getByRole('heading', { level: 2, name: 'Dual op-amp' })).toBeVisible();
  });

  test('links a link-only datasheet to the official PDF at the cited page', async ({ page }) => {
    await page.goto('/#/mcu?pin=IOL.3');
    const link = page.getByRole('link', { name: /^Source 1: .*page 97/ });
    await expect(link).toHaveAttribute('href', /DS40002061B\.pdf#page=97$/);
    await expect(link).toHaveAttribute('target', '_blank');
  });
});

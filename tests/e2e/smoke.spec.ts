import { expect, test } from '@playwright/test';

test('home page loads and links to the microcontroller lab', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('inside');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Microcontroller lab' })
    .click();
  await expect(page).toHaveURL(/#\/mcu$/);
  await expect(page.getByRole('heading', { level: 1, name: /Microcontroller lab/ })).toBeAttached();
});

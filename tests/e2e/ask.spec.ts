import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// Needs the built search index and its models (npm run ask:build); skipped until then.
const built = existsSync(new URL('../../public/ask/manifest.json', import.meta.url));

test.describe('Ask', () => {
  test.skip(!built, 'no search index yet: run npm run ask:build');

  test.beforeEach(async ({ page }) => {
    // Passages only: the test never downloads an answer model or calls an API.
    await page.addInitScript(() =>
      sessionStorage.setItem('hardware-explorer.ask', JSON.stringify({ provider: 'passages' })),
    );
  });

  test('finds the page that answers a question and opens it', async ({ page }) => {
    await page.goto('/#/ask');
    await page
      .getByRole('searchbox', { name: 'Your question' })
      .fill('How much current can the 3.3 V pin supply?');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();

    const results = page.getByRole('region', { name: 'Most relevant passages' });
    await expect(results.getByRole('listitem')).toHaveCount(5, { timeout: 60_000 });
    await expect(results.getByText(/full pinout, page [1345]/).first()).toBeVisible();

    await results
      .getByRole('button', { name: /full pinout, page/ })
      .first()
      .click();
    const viewer = page.getByRole('dialog', { name: 'Arduino UNO Rev3 full pinout' });
    await expect(viewer.locator('.pdf-page canvas')).toBeVisible();
  });
});

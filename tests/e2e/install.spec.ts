import { expect, test } from '@playwright/test';

test('the app can be installed: a manifest with icons, and a service worker', async ({
  page,
  request,
}) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBe('./manifest.webmanifest');
  const manifest = (await (await request.get('/manifest.webmanifest')).json()) as {
    name: string;
    display: string;
    start_url: string;
    icons: { src: string; sizes: string }[];
  };
  expect(manifest).toMatchObject({ name: 'Hardware Explorer', display: 'standalone' });
  for (const size of ['192x192', '512x512']) {
    const icon = manifest.icons.find((i) => i.sizes === size)!;
    const res = await request.get(`/${icon.src}`);
    expect(res.headers()['content-type']).toContain('image/png');
  }
  // Chromium's own installability check needs a service worker controlling the page.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
});

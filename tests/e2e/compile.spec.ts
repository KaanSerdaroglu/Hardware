import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const committedHex = (id: string) =>
  readFileSync(join(root, 'public', 'sketches', `${id}.hex`), 'utf8');

/** The program the page compiled, from its "Download .hex" link. */
async function downloadedHex(page: Page) {
  const href = await page.getByRole('link', { name: 'Download .hex' }).getAttribute('href');
  expect(href).toMatch(/^data:text\/plain/);
  return decodeURIComponent(href!.slice(href!.indexOf(',') + 1));
}

async function openCode(page: Page, id: string) {
  await page.goto(`/#/mcu?sketch=${id}`);
  await expect(page.locator('.run-status')).toContainText('ms', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Code', exact: true }).click();
}

/** Edit a copy of the loaded demo, replacing My sketch if one is kept. */
async function editCopy(page: Page, title: string) {
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const replace = page.getByRole('button', { name: `Edit a copy of ${title}` });
  if (await replace.isVisible()) await replace.click();
  await expect(page.getByRole('button', { name: 'Compile and run' })).toBeVisible();
}

async function compileAndWait(page: Page, timeout: number) {
  await page.getByRole('button', { name: 'Compile and run' }).click();
  await expect(page.getByRole('list', { name: 'Source of My sketch' })).toBeVisible({ timeout });
}

test.describe('compiling in the browser', () => {
  test('Blink compiles to the committed bytes, in under 10 s once the compiler is loaded', async ({
    page,
  }) => {
    await openCode(page, 'blink');
    await editCopy(page, 'Blink');
    // The first compile downloads the compiler (about 20 MB) and shows its progress.
    await page.getByRole('button', { name: 'Compile and run' }).click();
    await expect(page.locator('.sim-editor-status')).toContainText(
      /Loading the compiler|Compiling/,
    );
    await expect(page.getByRole('list', { name: 'Source of My sketch' })).toBeVisible({
      timeout: 120_000,
    });
    expect(await downloadedHex(page)).toBe(committedHex('blink'));

    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const t0 = Date.now();
    await compileAndWait(page, 10_000);
    const ms = Date.now() - t0;
    test.info().annotations.push({ type: 'compile time', description: `Blink: ${ms} ms` });
    expect(ms).toBeLessThan(10_000);

    // The learner's own program steps line by line, like the demos.
    await page.getByRole('button', { name: 'Step line' }).click();
    await expect(page.locator('.code-lines li.current')).toHaveCount(1);
  });

  test('every demo compiles in the browser to its committed bytes', async ({ page }) => {
    test.setTimeout(240_000);
    const demos = ['analog-read', 'blink', 'button', 'fade', 'serial-hello', 'spi-send'];
    for (const id of demos) {
      await openCode(page, id);
      const title = (await page.locator('.run-sketch select option:checked').textContent())!;
      await editCopy(page, title);
      await compileAndWait(page, 120_000);
      expect(await downloadedHex(page), id).toBe(committedHex(id));
    }
  });

  test('a mistake gets GCC’s message, the line marked, and a way back to the demo', async ({
    page,
  }) => {
    await openCode(page, 'blink');
    await editCopy(page, 'Blink');
    await page.locator('.cm-content').click();
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText(
      'void setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH)\n  delay(500);\n}\n',
    );
    await page.keyboard.press('Control+Enter');
    await expect(page.locator('.sim-editor-status')).toContainText('The compiler found 1 error', {
      timeout: 120_000,
    });
    await expect(page.locator('.cm-line-error')).toHaveCount(1);
    await expect(page.locator('.cm-line-error')).toContainText('delay(500);');
    await page.getByRole('button', { name: 'line 7' }).click();
    await expect(page.locator('.cm-content')).toBeFocused();
    await page.getByText('What the compiler said').click();
    await expect(page.locator('.sim-compile-messages pre')).toContainText("expected ';' before");

    const { violations } = await new AxeBuilder({ page })
      .include('.sim-strip')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(violations.map((v) => v.id)).toEqual([]);

    // The text is kept as My sketch; the demo comes back unchanged.
    await page.reload();
    await page.getByRole('button', { name: 'Code', exact: true }).click();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(page.getByText('Your own sketch is kept in this browser')).toBeVisible();
    await page.getByRole('button', { name: 'Open my sketch' }).click();
    await expect(page.locator('.cm-content')).toContainText('digitalWrite(13, HIGH)');
    await page.getByRole('button', { name: 'Back to the demo' }).click();
    await expect(page.getByRole('list', { name: 'Source of Blink' })).toBeVisible();
  });

  test('after one visit, the board and the compiler work offline', async ({ page, context }) => {
    await openCode(page, 'blink');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    // From now on the service worker sees, and keeps, every file the page loads.
    await page.reload();
    await expect(page.locator('.run-status')).toContainText('ms', { timeout: 30_000 });
    await page.getByRole('button', { name: 'Code', exact: true }).click();
    await editCopy(page, 'Blink');
    await compileAndWait(page, 120_000);

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('.run-status')).toContainText('ms', { timeout: 30_000 });
    await page.getByRole('button', { name: 'Code', exact: true }).click();
    await editCopy(page, 'Blink');
    await compileAndWait(page, 120_000);
    expect(await downloadedHex(page)).toBe(committedHex('blink'));
    await context.setOffline(false);
  });
});

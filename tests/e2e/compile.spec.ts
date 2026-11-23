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
  await expect(page.locator('.sim-strip .cm-content')).toBeVisible();
}

/** Save and run, replacing My sketch if a different one is kept; waits for it to run. */
async function saveAndWait(page: Page, timeout: number) {
  await page.getByRole('button', { name: 'Save and run' }).click();
  const replace = page.getByRole('button', { name: 'Replace My sketch and run' });
  const hex = page.getByRole('link', { name: 'Download .hex' });
  await expect(replace.or(hex)).toBeVisible({ timeout });
  if (await replace.isVisible()) await replace.click();
  await expect(hex).toBeVisible({ timeout });
}

/** Replaces the editor's text, as typing would. */
async function typeOver(page: Page, text: string) {
  await page.locator('.sim-strip .cm-content').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(text);
}

test.describe('compiling in the browser', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
    // Leaving with unsaved changes asks first; these tests always mean to leave.
    page.on('dialog', (d) => void d.accept());
  });

  test('Blink compiles to the committed bytes, in under 10 s once the compiler is loaded', async ({
    page,
  }) => {
    await openCode(page, 'blink');
    // The first compile downloads the compiler (about 20 MB) and shows its progress.
    await page.getByRole('button', { name: 'Save and run' }).click();
    await expect(page.locator('.sim-editor-status')).toContainText(
      /Loading the compiler|Compiling/,
    );
    await expect(page.getByRole('link', { name: 'Download .hex' })).toBeVisible({
      timeout: 120_000,
    });
    expect(await downloadedHex(page)).toBe(committedHex('blink'));

    await page.getByRole('button', { name: 'Back to the demo' }).click();
    await expect(page.locator('.run-sketch select')).toHaveValue('blink');
    const t0 = Date.now();
    await saveAndWait(page, 10_000);
    const ms = Date.now() - t0;
    test.info().annotations.push({ type: 'compile time', description: `Blink: ${ms} ms` });
    expect(ms).toBeLessThan(10_000);

    // The learner's own program steps line by line, like the demos.
    await page.getByRole('button', { name: 'Step line' }).click();
    await expect(page.locator('.sim-strip .cm-line-current')).toHaveCount(1);
  });

  test('every demo compiles in the browser to its committed bytes', async ({ page }) => {
    test.setTimeout(240_000);
    const demos = ['analog-read', 'blink', 'button', 'fade', 'serial-hello', 'spi-send'];
    for (const id of demos) {
      await openCode(page, id);
      await saveAndWait(page, 120_000);
      expect(await downloadedHex(page), id).toBe(committedHex(id));
    }
  });

  test('edits run only once saved, and can be discarded', async ({ page }) => {
    await openCode(page, 'blink');
    await page.getByRole('button', { name: 'Step line' }).click();
    await expect(page.locator('.sim-strip .cm-line-current')).toHaveCount(1);

    await typeOver(page, 'void setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n}\n');
    await expect(page.locator('.sim-editor-status')).toContainText('Unsaved changes');
    // Nothing changed on the board, and the line markers wait for a save.
    await expect(page.locator('.run-sketch select')).toHaveValue('blink');
    await expect(page.locator('.sim-strip .cm-line-current')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Step line' })).toBeDisabled();

    await page.getByRole('button', { name: 'Discard changes' }).click();
    await expect(page.locator('.sim-strip .cm-content')).toContainText('delay(1000);');
    await expect(page.locator('.sim-editor-status')).not.toContainText('Unsaved');

    // Ctrl+S saves: it compiles, keeps the text as My sketch and runs it.
    await typeOver(page, 'void setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n}\n');
    await page.keyboard.press('Control+s');
    await expect(page.getByRole('link', { name: 'Download .hex' })).toBeVisible({
      timeout: 120_000,
    });
    await expect(page.locator('.run-sketch select')).toHaveValue('__mine__');
    expect(
      await page.evaluate(() => localStorage.getItem('hardware-explorer:my-sketch')),
    ).toContain('void loop() {\\n}');

    // Saving a demo now asks before it replaces that different My sketch.
    await page.getByRole('button', { name: 'Back to the demo' }).click();
    await expect(page.locator('.run-sketch select')).toHaveValue('blink');
    await page.getByRole('button', { name: 'Save and run' }).click();
    await expect(page.getByRole('alertdialog')).toContainText('in place of the different sketch');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('.run-sketch select')).toHaveValue('blink');
  });

  test('breakpoints are set in the editor: a click on a line number, or F9', async ({ page }) => {
    await openCode(page, 'blink');
    const gutter = (n: number) =>
      page.locator('.sim-strip .cm-lineNumbers .cm-gutterElement', {
        hasText: new RegExp(`^${n}$`),
      });
    await gutter(13).click();
    await expect(gutter(13)).toHaveClass(/cm-breakpoint/);
    await expect(page.locator('.run-status')).toContainText('paused', { timeout: 5000 });
    await expect(page.locator('.sim-strip .cm-line-current')).toContainText('digitalWrite');
    await gutter(13).click();
    await expect(gutter(13)).not.toHaveClass(/cm-breakpoint/);
    // F9 on the line the cursor is on.
    await page.locator('.sim-strip .cm-line', { hasText: 'delay(1000);' }).first().click();
    await page.keyboard.press('F9');
    await expect(gutter(14)).toHaveClass(/cm-breakpoint/);
  });

  test('a mistake gets GCC’s message and the line marked; the board keeps running', async ({
    page,
  }) => {
    await openCode(page, 'blink');
    await typeOver(
      page,
      'void setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH)\n  delay(500);\n}\n',
    );
    await page.keyboard.press('Control+Enter');
    await expect(page.locator('.sim-editor-status')).toContainText('The compiler found 1 error', {
      timeout: 120_000,
    });
    await expect(page.locator('.sim-editor-status')).toContainText('keeps running');
    await expect(page.locator('.run-sketch select')).toHaveValue('blink');
    await expect(page.locator('.cm-line-error')).toHaveCount(1);
    await expect(page.locator('.cm-line-error')).toContainText('delay(500);');
    await page.getByRole('button', { name: 'line 7' }).click();
    await expect(page.locator('.sim-strip .cm-content')).toBeFocused();
    await page.getByText('What the compiler said').click();
    await expect(page.locator('.sim-compile-messages pre')).toContainText("expected ';' before");

    const { violations } = await new AxeBuilder({ page })
      .include('.sim-strip')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(violations.map((v) => v.id)).toEqual([]);

    // Unsaved text lasts for the visit only; the demo comes back unchanged.
    await page.reload();
    await page.getByRole('button', { name: 'Code', exact: true }).click();
    await expect(page.locator('.sim-strip .cm-content')).toContainText('delay(1000);');
  });

  test('the code is read-only during a tour', async ({ page }) => {
    await page.goto('/#/mcu?tour=blink&step=1');
    await expect(page.locator('.sim-strip .code-lines')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.sim-strip')).toContainText('Editing is off during a tour.');
    await expect(page.getByRole('button', { name: 'Save and run' })).toHaveCount(0);
  });

  test('after one visit, the board and the compiler work offline', async ({ page, context }) => {
    await openCode(page, 'blink');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    // From now on the service worker sees, and keeps, every file the page loads.
    await page.reload();
    await expect(page.locator('.run-status')).toContainText('ms', { timeout: 30_000 });
    await page.getByRole('button', { name: 'Code', exact: true }).click();
    await saveAndWait(page, 120_000);

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('.run-status')).toContainText('ms', { timeout: 30_000 });
    // The link names the demo, so Blink runs again after the reload.
    await page.getByRole('button', { name: 'Code', exact: true }).click();
    await saveAndWait(page, 120_000);
    expect(await downloadedHex(page)).toBe(committedHex('blink'));
    await context.setOffline(false);
  });
});

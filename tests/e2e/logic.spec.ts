import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const paper = (page: Page) => page.locator('.logic-circuit-paper');
const outputs = (page: Page) => page.getByRole('region', { name: /Inputs and outputs/ });
const port = (page: Page, net: string) =>
  page
    .locator('.logic-port')
    .filter({ has: page.locator('.logic-port-name', { hasText: new RegExp(`^${net}$`) }) });

/** Opens a module and waits until Yosys has built it and DigitalJS has drawn it. */
async function open(page: Page, id: string) {
  await page.goto(`/#/logic?module=${id}`);
  // The first visit also loads Yosys (about 16 MB) in its worker.
  await expect(paper(page)).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
}

test.describe('logic lab', () => {
  test('each starter synthesises and draws in under 5 seconds from Build', async ({ page }) => {
    for (const id of ['gates', 'mux', 'adder', 'counter', 'traffic']) {
      await open(page, id);
      await paper(page).evaluate((el: HTMLElement) => (el.dataset.ready = 'stale'));
      const t0 = Date.now();
      await page.getByRole('button', { name: 'Build', exact: true }).click();
      await expect(paper(page)).toHaveAttribute('data-ready', 'true', { timeout: 5_000 });
      const ms = Date.now() - t0;
      test.info().annotations.push({ type: 'build time', description: `${id}: ${ms} ms` });
      expect(ms, id).toBeLessThan(5_000);
      await expect(page.locator('.logic-status')).toContainText('Built in');
    }
  });

  test('gates respond to the switches and to clicks in the diagram', async ({ page }) => {
    await open(page, 'gates');
    await expect(port(page, 'y_not')).toContainText('1');
    await page.getByRole('button', { name: 'a: 0' }).click();
    await page.getByRole('button', { name: 'b: 0' }).click();
    await expect(port(page, 'y_and')).toContainText('1');
    await expect(port(page, 'y_xor')).toContainText('0');
    // Clicking input b's button in the circuit itself turns b off again.
    await paper(page).locator('[data-type="Button"] .btnface').nth(1).click();
    await expect(page.getByRole('button', { name: 'b: 0' })).toBeVisible();
    await expect(port(page, 'y_and')).toContainText('0');
    await expect(port(page, 'y_xor')).toContainText('1');
  });

  test('the adder takes numbers and shows the carry', async ({ page }) => {
    await open(page, 'adder');
    await page.getByRole('spinbutton', { name: /^a / }).fill('9');
    await page.getByRole('spinbutton', { name: /^b / }).fill('8');
    await expect(port(page, 'y')).toContainText('1');
    await expect(port(page, 'carry')).toContainText('1');
  });

  test('the counter steps, runs, and records waveforms', async ({ page }) => {
    await open(page, 'counter');
    await expect(outputs(page)).toContainText('is not known yet');
    await page.getByRole('button', { name: 'reset: 0' }).click();
    await page.getByRole('button', { name: 'Step' }).click();
    await expect(port(page, 'count')).toContainText('0000');
    await page.getByRole('button', { name: 'reset: 1' }).click();
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Step' }).click();
    await expect(port(page, 'count')).toContainText('0011');

    await page.getByRole('button', { name: '10 Hz' }).click();
    await page.getByRole('button', { name: 'Run' }).click();
    await page.waitForTimeout(1200);
    await page.getByRole('button', { name: 'Pause' }).click();
    const count = Number(await port(page, 'count').locator('.logic-value').textContent());
    expect(count).not.toBe(3);

    await page.getByRole('button', { name: 'Waveforms' }).click();
    await expect(page.locator('.logic-wave-row')).toHaveCount(3);
    await page.getByRole('button', { name: 'Show as a table' }).click();
    const table = page.getByRole('region', { name: 'Signal values' });
    await expect(table.getByRole('columnheader', { name: 'count' })).toBeVisible();
    await expect(table.getByRole('cell', { name: '3', exact: true }).first()).toBeVisible();
  });

  test('a mistake gets a plain-English message, the line marked, and Yosys’s own words', async ({
    page,
  }) => {
    await open(page, 'mine');
    const editor = page.locator('.cm-content');
    await editor.click();
    // Remove the semicolon after "assign y = a".
    await page.getByRole('textbox', { name: /Verilog source of My module/ }).press('Control+End');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('End');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Control+Enter');

    await expect(page.locator('.logic-status')).toContainText('The build failed');
    const messages = page.locator('.logic-messages');
    await expect(messages).toContainText('A semicolon is probably missing');
    await expect(messages.locator('summary', { hasText: 'What Yosys said' })).toBeVisible();
    await expect(messages.locator('.logic-yosys')).toContainText('ERROR');
    await expect(page.locator('.cm-line-error')).toHaveCount(1);
    await expect(page.locator('.cm-line-error')).toContainText('assign y = a');
    await page.getByRole('button', { name: 'line 6' }).click();
    await expect(editor).toBeFocused();

    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });

  test('edits are kept in the browser, and Reset to original brings the starter back', async ({
    page,
  }) => {
    await open(page, 'mux');
    await page.locator('.cm-content').click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('// my note');
    await page.reload();
    await expect(page.locator('.cm-content')).toContainText('// my note');
    await page.getByRole('button', { name: 'Reset to original' }).click();
    await expect(page.locator('.cm-content')).not.toContainText('// my note');
    await expect(page.getByRole('button', { name: 'Reset to original' })).toHaveCount(0);
  });

  test('the counter links to Timer/Counter0, whose card links to its lessons', async ({ page }) => {
    await open(page, 'counter');
    await page.getByRole('link', { name: 'Timer/Counter0 in the chip explorer' }).click();
    await expect(page).toHaveURL(/mcu\/chip\/atmega328p\?block=timer0/);
    await expect(
      page.getByRole('link', { name: 'Lesson: Build Timer0’s PWM output' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Lesson: Build Timer0’s counter' }).click();
    await expect(page).toHaveURL(/logic\?lesson=counter/);
    await expect(paper(page)).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  });

  test('the licences page lists the packages that ship, with their texts', async ({ page }) => {
    await page.goto('/#/licences');
    for (const name of ['digitaljs', '@yowasp/yosys', '@codemirror/view', 'react'])
      await expect(
        page.locator('.licence-list summary', {
          hasText: new RegExp(`^${name.replace('/', '\\/')} `),
        }),
      ).toBeVisible();
    await page.locator('summary', { hasText: /^digitaljs / }).click();
    await expect(page.getByRole('region', { name: 'digitaljs LICENSE' })).toContainText(
      'Redistribution',
    );
  });
});

import { openCircuitTool } from './helpers/circuit';
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';

/** Chooses an option with the keyboard only: focus the select, then arrow keys. */
async function keySelect(select: Locator, label: RegExp | string) {
  const matches = (o: string) => (typeof label === 'string' ? o.trim() === label : label.test(o));
  await select.focus();
  await select.press('Home');
  for (let i = 0; i < 80; i++) {
    const chosen = await select.evaluate(
      (el: HTMLSelectElement) => el.selectedOptions[0]?.textContent ?? '',
    );
    if (matches(chosen)) return;
    await select.press('ArrowDown');
  }
  throw new Error(`no option ${String(label)}`);
}
async function keyPress(button: Locator) {
  await button.focus();
  await button.press('Enter');
}
const panel = (page: Page) => page.locator('.circuit-lesson');
const status = (page: Page) => page.getByTestId('lesson-status');
async function wireByKeyboard(page: Page, from: [string, RegExp], to: [string, RegExp]) {
  await keySelect(page.getByRole('combobox', { name: 'From component', exact: true }), from[0]);
  await keySelect(page.getByRole('combobox', { name: 'From terminal', exact: true }), from[1]);
  await keySelect(page.getByRole('combobox', { name: 'To component', exact: true }), to[0]);
  await keySelect(page.getByRole('combobox', { name: 'To terminal', exact: true }), to[1]);
  await keyPress(page.getByRole('button', { name: 'Add wire', exact: true }));
}

test('LED lesson completed with the keyboard only, from the Tours page', async ({
  page,
}, testInfo) => {
  await page.goto('/#/tours');
  await page.getByRole('link', { name: 'An LED and its resistor', exact: true }).click();
  await expect(panel(page)).toContainText('step 1 of 4');
  await expect(status(page)).toContainText('Goal met', { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'A dark LED', exact: true })).toBeFocused();
  await panel(page).screenshot({ path: testInfo.outputPath('phase7-lesson-step1.png') });
  await keyPress(page.getByRole('button', { name: 'Next', exact: true }));

  await expect(panel(page)).toContainText('step 2 of 4');
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
  await openCircuitTool(page, /^Wires/, true);
  await keyPress(page.getByRole('button', { name: /^Disconnect Resistor · B to LED · Cathode$/ }));
  await keyPress(page.getByRole('button', { name: /^Disconnect LED · Anode to Arduino Uno/ }));
  await wireByKeyboard(page, ['Resistor', /^B$/], ['LED', /^Anode$/]);
  await wireByKeyboard(page, ['LED', /^Cathode$/], ['Arduino Uno', /^GND \(POWER\.6\)/]);
  await expect(status(page)).toContainText('Goal met', { timeout: 20_000 });
  await expect(panel(page)).toContainText('Met: About 10 mA flows');
  await keyPress(page.getByRole('button', { name: 'Next', exact: true }));

  await expect(panel(page)).toContainText('step 3 of 4');
  await keySelect(page.getByRole('combobox', { name: 'Edit component', exact: true }), 'Resistor');
  const ohms = page.getByLabel('Resistance (Ω)', { exact: true });
  await ohms.focus();
  await ohms.press('ControlOrMeta+a');
  await ohms.pressSequentially('680');
  await keyPress(page.getByRole('button', { name: 'Save component', exact: true }));
  await expect(status(page)).toContainText('Goal met', { timeout: 20_000 });
  await keyPress(page.getByRole('button', { name: 'Next', exact: true }));

  await expect(panel(page)).toContainText('step 4 of 4');
  await keyPress(page.getByRole('button', { name: 'Finish', exact: true }));
  await expect(panel(page)).toHaveCount(0);
  await keyPress(page.locator('.circuit-lessons-menu > summary'));
  await expect(
    page.getByRole('combobox', { name: 'Lesson', exact: true }).locator('option').first(),
  ).toContainText('(finished)');
  await page.goto('/#/tours');
  await expect(
    page.locator('.tour-list li').filter({ hasText: 'An LED and its resistor' }),
  ).toContainText('finished in this browser');
});

test('serial lesson: the fix is checked against the live terminal', async ({ page }) => {
  await page.goto('/#/circuits?lesson=serial-wires&step=1');
  await expect(status(page)).toContainText('Goal met', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await openCircuitTool(page, /^Wires/);
  await page.getByRole('button', { name: /^Disconnect UART terminal · TX/ }).click();
  await page.getByRole('button', { name: /^Disconnect UART terminal · RX/ }).click();
  for (const [terminal, pin] of [
    ['TX', /^D0 /],
    ['RX', /^D1 /],
  ] as const) {
    await page
      .getByRole('combobox', { name: 'From component', exact: true })
      .selectOption({ label: 'UART terminal' });
    await page.getByRole('combobox', { name: 'From terminal', exact: true }).selectOption(terminal);
    await page
      .getByRole('combobox', { name: 'To component', exact: true })
      .selectOption({ label: 'Arduino Uno' });
    const value = await page
      .getByRole('combobox', { name: 'To terminal', exact: true })
      .locator('option')
      .filter({ hasText: pin })
      .getAttribute('value');
    await page.getByRole('combobox', { name: 'To terminal', exact: true }).selectOption(value!);
    await page.getByRole('button', { name: 'Add wire', exact: true }).click();
  }
  await expect(panel(page)).toContainText('1 goal still to meet');
  await page.getByRole('button', { name: 'Reset simulation', exact: true }).click();
  await page.getByRole('button', { name: 'Run circuit', exact: true }).click();
  await expect(status(page)).toContainText('Goal met', { timeout: 20_000 });
  await expect(page.getByTestId('terminal-log-terminal')).toContainText('Hello from');
});

test('an exported project reopens identically in a fresh browser', async ({ page, browser }) => {
  for (const name of ['UART echo', 'Floating button input']) {
    await page.goto('/#/circuits');
    await page.getByRole('combobox', { name: 'Example circuit', exact: true }).selectOption(name);
    await page
      .getByRole('button', { name: 'Load example (replaces draft; undo available)', exact: true })
      .click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export project', exact: true }).click();
    const text = await readFile((await (await download).path())!, 'utf8');

    const fresh = await browser.newContext();
    const other = await fresh.newPage();
    await other.goto('/#/circuits');
    await openCircuitTool(other, 'Your project');
    await other.getByLabel('Import project', { exact: true }).setInputFiles({
      name: 'shared.circuit.json',
      mimeType: 'application/json',
      buffer: Buffer.from(text),
    });
    await expect(other.getByTestId('circuit-run-state')).toContainText('Paused');
    const stored = await other.evaluate(() => localStorage.getItem('hardware-explorer:circuit:v1'));
    expect(JSON.parse(stored!)).toEqual(JSON.parse(text));
    await expect(
      other.getByRole('button', { name: 'Reset simulation', exact: true }),
    ).toBeEnabled();
    await other.getByRole('button', { name: 'Run circuit', exact: true }).click();
    if (name === 'UART echo')
      await expect(other.getByTestId('terminal-log-terminal')).toContainText(
        'Hello from the ATmega328P!',
        { timeout: 20_000 },
      );
    else
      await expect(other.locator('.circuit-sim-diagnostics')).toContainText(
        'without a determinate digital level',
        { timeout: 20_000 },
      );
    await fresh.close();
  }
});

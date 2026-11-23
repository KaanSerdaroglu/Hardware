import { openCircuitTool } from './helpers/circuit';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';

async function add(page: Page, kind: string) {
  await page.getByRole('combobox', { name: 'Component type', exact: true }).selectOption(kind);
  await page.getByRole('button', { name: 'Add component', exact: true }).click();
}
async function endpoint(page: Page, label: string, component: string, terminal: string) {
  await openCircuitTool(
    page,
    label === 'Lead' || label === 'Hole' ? /^Breadboard insertions/ : /^Wires/,
  );
  await page
    .getByRole('combobox', { name: `${label} component`, exact: true })
    .selectOption({ label: component });
  await page
    .getByRole('combobox', { name: `${label} terminal`, exact: true })
    .selectOption(terminal);
}

test('creates a UART connection plan, undoes it, and round trips a portable project', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Circuit projects', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Circuit projects', exact: true })).toBeVisible();
  await expect(
    page.getByText('Arrange, wire and simulate a 3D Arduino Uno circuit', { exact: false }),
  ).toBeVisible();
  await add(page, 'uart');
  await openCircuitTool(page, /^Wires/);
  await page
    .getByRole('combobox', { name: 'From component', exact: true })
    .selectOption({ label: 'Arduino Uno' });
  const tx = await page
    .getByRole('combobox', { name: 'From terminal', exact: true })
    .locator('option')
    .filter({ hasText: /^D1 / })
    .getAttribute('value');
  await page.getByRole('combobox', { name: 'From terminal', exact: true }).selectOption(tx!);
  await endpoint(page, 'To', 'UART terminal 1', 'RX');
  await page.getByRole('button', { name: 'Add wire', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Wires (1)', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Wires (0)', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Wires (1)', exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Saved in this browser');
  await openCircuitTool(page, 'Saved program');
  await page
    .getByRole('combobox', { name: 'Bundled program', exact: true })
    .selectOption({ index: 1 });
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export project', exact: true }).click();
  const download = await downloadPromise;
  const text = await readFile((await download.path())!, 'utf8');
  const exported = JSON.parse(text);
  expect(exported.wires).toHaveLength(1);
  expect(exported.program.kind).toBe('bundled');
  await openCircuitTool(page, 'Your project');
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Components (2)', exact: true })).toBeVisible();
  await page.getByLabel('Import project', { exact: true }).setInputFiles({
    name: 'saved.circuit.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
  await expect(page.getByRole('heading', { name: 'Wires (1)', exact: true })).toBeVisible();
  const stored = await page.evaluate(() => localStorage.getItem('hardware-explorer:circuit:v1'));
  expect(JSON.parse(stored!)).toEqual(exported);
  await page.getByLabel('Import project', { exact: true }).setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{broken'),
  });
  await expect(
    page.getByText('The project file is not valid JSON.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Wires (1)', exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('hardware-explorer:circuit:v1'))).toBe(
    stored,
  );
});

test('insertion highlights a tie strip and reports occupied holes without changing the circuit', async ({
  page,
}) => {
  await page.goto('/#/circuits');
  await add(page, 'resistor');
  await openCircuitTool(page, 'Inspect connections');
  await endpoint(page, 'Lead', 'Resistor 1', 'a');
  await endpoint(page, 'Hole', 'Virtual breadboard', 'A1');
  await page.getByRole('button', { name: 'Insert lead', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Connected terminals (6)', exact: true }),
  ).toBeVisible();
  await expect(page.locator('.circuit-breadboard .connected')).toHaveCount(5);
  await expect(page.locator('.circuit-breadboard .occupied')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Save placement', exact: true })).toBeDisabled();
  await page.getByRole('combobox', { name: 'Lead terminal', exact: true }).selectOption('b');
  await page.getByRole('button', { name: 'Insert lead', exact: true }).click();
  await expect(
    page.getByText('Virtual breadboard · A1 is already occupied.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Disconnect the existing lead or wire, or use another connected breadboard hole or a junction.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Breadboard insertions (1)', exact: true }),
  ).toBeVisible();
  await page.getByRole('combobox', { name: 'Hole terminal', exact: true }).selectOption('A2');
  await page.getByRole('button', { name: 'Insert lead', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Breadboard insertions (2)', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Edit component', exact: true })
    .selectOption({ label: 'Virtual breadboard' });
  await page.getByLabel('X (mm)', { exact: true }).fill('250');
  await page.getByLabel('Rotation (°)', { exact: true }).fill('90');
  await page.getByRole('button', { name: 'Save placement', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Edit component', exact: true })
    .selectOption({ label: 'Resistor 1' });
  await expect(page.getByLabel('X (mm)', { exact: true })).toHaveValue('180');
  await expect(page.getByLabel('Z (mm)', { exact: true })).toHaveValue('-100');
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Breadboard insertions (2)', exact: true }),
  ).toBeVisible();
});

test('corrupt autosave is preserved and recovery controls are visible', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('hardware-explorer:circuit:v1', '{corrupt'));
  await page.goto('/#/circuits');
  await expect(page.getByRole('status')).toContainText('Autosave is blocked');
  await add(page, 'led');
  expect(await page.evaluate(() => localStorage.getItem('hardware-explorer:circuit:v1'))).toBe(
    '{corrupt',
  );
  await expect(
    page.getByRole('button', { name: 'Export existing saved copy', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Replace saved copy with this draft', exact: true })
    .click();
  await expect(page.getByRole('status')).toContainText('Saved in this browser');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Components (3)', exact: true })).toBeVisible();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`circuit editor is accessible and fits a phone in ${colorScheme} mode`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme });
    await page.goto('/#/circuits');
    await expect(
      page.getByRole('heading', { name: 'Circuit projects', exact: true }),
    ).toBeVisible();
    await add(page, 'resistor');
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations).toEqual([]);
    expect(
      await page.locator('.circuit-page').evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

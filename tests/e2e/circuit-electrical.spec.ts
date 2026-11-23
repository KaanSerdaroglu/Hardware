import { openCircuitTool } from './helpers/circuit';
import { expect, test, type Page } from '@playwright/test';

async function example(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Example circuit', exact: true }).selectOption(name);
  await page
    .getByRole('button', { name: 'Load example (replaces draft; undo available)', exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Reset simulation', exact: true })).toBeEnabled();
}
test('solves the LED example, reports a short, resolves it with undo, and restores paused', async ({
  page,
}, testInfo) => {
  await page.goto('/#/circuits');
  await example(page, 'Powered LED');
  await expect(page.getByRole('cell', { name: '10.0000 mA', exact: true }).first()).toBeVisible();
  await page.waitForFunction(() => window.__circuitScene?.ready());
  await page.locator('.circuit-stage').screenshot({ path: testInfo.outputPath('phase4-led.png') });
  await page.getByRole('heading', { name: 'Measurements', exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('phase4-measurements.png') });
  await page.getByRole('button', { name: 'Run circuit', exact: true }).click();
  await expect(page.getByTestId('circuit-run-state')).toContainText('Running');
  await openCircuitTool(page, /^Wires/);
  // Use spare power/ground header contacts: occupancy still applies to simulation examples.
  await page.getByRole('combobox', { name: 'From component', exact: true }).selectOption('uno-1');
  await page.getByRole('combobox', { name: 'From terminal', exact: true }).selectOption('ICSP.2');
  await page.getByRole('combobox', { name: 'To component', exact: true }).selectOption('uno-1');
  await page.getByRole('combobox', { name: 'To terminal', exact: true }).selectOption('POWER.7');
  await page.getByRole('button', { name: 'Add wire', exact: true }).click();
  await expect(page.getByTestId('circuit-run-state')).toContainText('Paused');
  await expect(
    page.getByText('Stopped: Different supply rails are directly connected.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Run circuit', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Run circuit', exact: true })).toBeEnabled();
  await expect(page.getByRole('cell', { name: '10.0000 mA', exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Run circuit', exact: true }).click();
  await page.reload();
  await expect(page.getByTestId('circuit-run-state')).toContainText('Paused');
  await expect(page.getByRole('cell', { name: '10.0000 mA', exact: true }).first()).toBeVisible();
});
test('runs the ADC fixture, operates the saved pot live, preserves layout execution, and resets explicitly', async ({
  page,
}) => {
  await page.goto('/#/circuits');
  await example(page, 'Potentiometer and ADC');
  await page.getByRole('button', { name: 'Run circuit', exact: true }).click();
  await expect(page.getByTestId('adc-sample')).toContainText('2.5000 V → 512');
  await page.getByLabel('Potentiometer live position').evaluate((input) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '0.75');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.getByTestId('adc-sample')).toContainText('1.2500 V → 256');
  await expect(page.getByTestId('circuit-run-state')).toContainText('Running');
  await openCircuitTool(page, 'Your project');
  await page.getByRole('textbox', { name: 'Project name', exact: true }).fill('ADC layout test');
  await page.getByRole('button', { name: 'Rename project', exact: true }).click();
  await page.getByRole('button', { name: 'Arrange', exact: true }).click();
  await page.getByRole('button', { name: 'Rotate +90°', exact: true }).click();
  await expect(page.getByTestId('circuit-run-state')).toContainText('Running');
  await page.getByRole('button', { name: 'Pause circuit', exact: true }).click();
  await expect(page.getByTestId('circuit-run-state')).toContainText('Paused');
  await page.getByRole('button', { name: 'Reset simulation', exact: true }).click();
  await expect(page.getByTestId('circuit-run-state')).toContainText('0 cycles');
  await expect(page.getByTestId('adc-sample')).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Potentiometer live position')).toHaveValue('0.75');
  await expect(page.getByTestId('circuit-run-state')).toContainText('Paused');
});
test('bundled button firmware follows the live control and provides measurements on a narrow screen', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/circuits');
  await example(page, 'Button and GPIO');
  await page.getByRole('button', { name: 'Run circuit', exact: true }).click();
  await expect(page.getByTestId('circuit-run-state')).toContainText('Running');
  await page.getByRole('button', { name: 'Press Pushbutton', exact: true }).click();
  await expect(page.getByRole('cell', { name: '9.3151 mA', exact: true }).first()).toBeVisible();
  await page.getByRole('heading', { name: 'Measurements', exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('phase4-phone.png') });
  await page.getByRole('button', { name: 'Release Pushbutton', exact: true }).click();
  await expect(page.getByTestId('circuit-run-state')).toContainText('Running');
  await expect(page.getByRole('row').filter({ hasText: 'LED · Anode → Cathode' })).toContainText(
    '0.0000 mA',
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
});

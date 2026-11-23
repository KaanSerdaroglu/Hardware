import { openCircuitTool } from './helpers/circuit';
import { expect, test, type Page } from '@playwright/test';

async function example(page: Page, name: string) {
  await page.goto('/#/circuits');
  await page.getByRole('combobox', { name: 'Example circuit', exact: true }).selectOption(name);
  await page
    .getByRole('button', { name: 'Load example (replaces draft; undo available)', exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Reset simulation', exact: true })).toBeEnabled();
}
async function resistance(page: Page, value: string) {
  await page
    .getByRole('combobox', { name: 'Edit component', exact: true })
    .selectOption('base-resistor');
  await page.getByLabel('Resistance (Ω)', { exact: true }).fill(value);
  await page.getByRole('button', { name: 'Save component', exact: true }).click();
}

test('NPN example switches visibly with real firmware and restores paused', async ({
  page,
}, testInfo) => {
  await example(page, 'NPN switch');
  const state = page.getByTestId('npn-state-switch');
  await expect(state).toContainText('Off');
  await expect(state).toContainText('5.0000 V');
  await page.getByRole('button', { name: 'Run circuit', exact: true }).click();
  await page.getByRole('button', { name: 'Press Pushbutton', exact: true }).click();
  await expect(state).toContainText('Saturated switch');
  await expect(page.getByRole('row').filter({ hasText: 'LED · Anode → Cathode' })).toContainText(
    '3.2512 mA',
  );
  await page.waitForFunction(() => window.__circuitScene?.ready());
  await page
    .locator('.circuit-stage')
    .screenshot({ path: testInfo.outputPath('phase5-switch-on.png') });
  await state.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('phase5-operating-point.png') });
  await page.getByRole('button', { name: 'Release Pushbutton', exact: true }).click();
  await expect(state).toContainText('Off');
  await expect(page.getByRole('row').filter({ hasText: 'LED · Anode → Cathode' })).toContainText(
    '0.0000 mA',
  );
  await page.reload();
  await expect(page.getByTestId('circuit-run-state')).toContainText('Paused');
  await expect(state).toContainText('Off');
});

test('weak drive and overload explanations survive correction in diagnostic history', async ({
  page,
}, testInfo) => {
  await example(page, 'NPN weak base drive');
  const state = page.getByTestId('npn-state-switch');
  await page.getByRole('button', { name: 'Run circuit', exact: true }).click();
  await page.getByRole('button', { name: 'Press Pushbutton', exact: true }).click();
  await expect(state).toContainText('Limited base drive');
  await expect(page.locator('.circuit-sim-diagnostics')).toContainText('conservative 10:1');
  await expect(page.locator('.circuit-sim-diagnostics')).toContainText('Reduce the base resistor');
  await resistance(page, '2200');
  await expect(page.getByTestId('circuit-run-state')).toContainText('Paused');
  await expect(state).toContainText('Saturated switch');
  await page.getByText(/Resolved simulation diagnostics \(/).click();
  await expect(
    page.locator('details').filter({ has: page.getByText(/Resolved simulation diagnostics \(/) }),
  ).toContainText('conservative 10:1');
  await resistance(page, '10');
  await expect(page.locator('.circuit-sim-diagnostics')).toContainText(
    'exceeds the 5 mA model envelope',
  );
  await expect(page.getByRole('button', { name: 'Run circuit', exact: true })).toBeDisabled();
  await page.locator('.circuit-sim-diagnostics').scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('phase5-overload.png') });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(state).toContainText('Saturated switch');
  await expect(page.getByRole('button', { name: 'Run circuit', exact: true })).toBeEnabled();
});

test('disconnecting an emitter reports the affected transistor and unknown readings', async ({
  page,
}) => {
  await example(page, 'NPN switch');
  await openCircuitTool(page, /^Wires/);
  await page.getByRole('button', { name: /^Disconnect NPN switch · Emitter/ }).click();
  await expect(page.getByTestId('npn-state-switch')).toContainText('Unknown');
  await expect(page.locator('.circuit-sim-diagnostics')).toContainText(
    'Emitter has no external connection',
  );
  await expect(page.locator('.circuit-sim-diagnostics')).toContainText('Emitter to GND');
  await expect(page.getByRole('button', { name: 'Run circuit', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByTestId('npn-state-switch')).toContainText('Off');
  await expect(page.getByRole('button', { name: 'Run circuit', exact: true })).toBeEnabled();
});

import { expect, test, type Page } from '@playwright/test';

async function example(page: Page, name: string) {
  await page.goto('/#/circuits');
  await page.getByRole('combobox', { name: 'Example circuit', exact: true }).selectOption(name);
  await page
    .getByRole('button', { name: 'Load example (replaces draft; undo available)', exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Reset simulation', exact: true })).toBeEnabled();
}
const log = (page: Page) => page.getByTestId('terminal-log-terminal');
const diagnostics = (page: Page) => page.locator('.circuit-sim-diagnostics');

test('UART echo: firmware greets and echoes through the wired terminal', async ({
  page,
}, testInfo) => {
  await example(page, 'UART echo');
  await expect(page.locator('.circuit-terminal-wiring')).toContainText('TX → Arduino Uno · D0');
  await page.getByRole('button', { name: 'Run circuit', exact: true }).click();
  await expect(log(page)).toContainText('Hello from the ATmega328P!', { timeout: 20_000 });
  await expect(page.locator('.circuit-terminal-wiring')).toContainText(
    '9615 baud 8N1, transmitter on, receiver on',
  );
  await page.getByLabel('Send text', { exact: true }).fill('hi there');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(log(page)).toContainText('You sent: hi there', { timeout: 20_000 });
  await expect(page.getByText('No active findings from the supported checks.')).toBeVisible();
  await log(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('phase6-echo.png') });
});

test('swapped TX/RX stops on contention and nothing bypasses the wiring', async ({ page }) => {
  await example(page, 'UART TX/RX swapped');
  await expect(diagnostics(page)).toContainText('TX is connected to Uno D1');
  await page.getByRole('button', { name: 'Run circuit', exact: true }).click();
  await expect(diagnostics(page)).toContainText('Serial lines must cross', { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Run circuit', exact: true })).toBeDisabled();
  await expect(log(page)).not.toContainText('Hello');
});

test('missing ground explains the undetermined RX line', async ({ page }, testInfo) => {
  await example(page, 'UART missing ground');
  await expect(diagnostics(page)).toContainText('GND is not connected to the circuit ground');
  await page.getByRole('button', { name: 'Run circuit', exact: true }).click();
  await expect(diagnostics(page)).toContainText('D0 (RXD) has no determinate level', {
    timeout: 20_000,
  });
  await diagnostics(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('phase6-missing-ground.png') });
});

test('baud mismatch shows framing errors, and matching the baud resolves it', async ({ page }) => {
  await example(page, 'UART baud mismatch');
  await page.getByRole('button', { name: 'Run circuit', exact: true }).click();
  await expect(log(page)).toContainText('framing error', { timeout: 20_000 });
  await expect(diagnostics(page)).toContainText('19200 baud 8N1');
  await page
    .getByRole('combobox', { name: 'Edit component', exact: true })
    .selectOption('terminal');
  await page.getByRole('combobox', { name: 'Baud rate (8N1)', exact: true }).selectOption('9600');
  await page.getByRole('button', { name: 'Save component', exact: true }).click();
  await expect(page.getByTestId('circuit-run-state')).toContainText('Paused');
  await expect(diagnostics(page)).not.toContainText('19200 baud 8N1');
  await page.getByText(/Resolved simulation diagnostics \(/).click();
  await expect(
    page.locator('details').filter({ has: page.getByText(/Resolved simulation diagnostics \(/) }),
  ).toContainText('framing error');
});

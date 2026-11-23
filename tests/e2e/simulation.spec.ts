import { expect, test, type Page } from '@playwright/test';

type Pin = { mode: string; high: boolean; duty: number; pwm: boolean };
type SimApi = { pin: (name: string) => Pin | undefined; leds: () => Record<string, number> };
const pin = (page: Page, name: string) =>
  page.evaluate(
    (n) => (window as unknown as { __hardwareExplorerSim: SimApi }).__hardwareExplorerSim.pin(n),
    name,
  );

test.describe('simulation', () => {
  test('Blink runs from a link and its pin toggles every second', async ({ page }) => {
    await page.goto('/#/mcu?sketch=blink');
    await expect(page.locator('.run-status')).toContainText('running');
    await expect.poll(async () => (await pin(page, 'PB5'))?.high, { timeout: 4000 }).toBe(true);
    await expect.poll(async () => (await pin(page, 'PB5'))?.high, { timeout: 4000 }).toBe(false);
    // The same running chip is visible from the chip explorer, with the demo kept in the URL.
    await page.getByRole('button', { name: 'Parts', exact: true }).click();
    await page.getByRole('button', { name: /ATmega328P microcontroller/ }).click();
    await page.getByRole('link', { name: 'Look inside the chip' }).click();
    await expect(page).toHaveURL(/#\/mcu\/chip\/atmega328p\?sketch=blink$/);
    await page.getByRole('button', { name: 'Pinout' }).click();
    await expect(page.locator('.pinout-pin[data-pin="19"] .pinout-level')).toHaveText(/^[01]$/);
  });

  test('pausing stops the clock, and +1 ms moves it by a millisecond', async ({ page }) => {
    await page.goto('/#/mcu?sketch=blink');
    await expect(page.locator('.run-status')).toContainText('running');
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.locator('.run-status')).toContainText('paused');
    const read = async () =>
      Number((await page.locator('.run-status .mono').innerText()).split(' ')[0]);
    const before = await read();
    await page.waitForTimeout(300);
    expect(await read()).toBe(before);
    // A first visit opens the tour list beside the board; the narrower bar keeps +1 ms under ⋯.
    const more = page.getByRole('button', { name: 'More simulation controls' });
    if (await more.isVisible()) await more.click();
    await page.getByRole('button', { name: '+1 ms' }).click();
    await expect.poll(read).toBeCloseTo(before + 1, 0);
  });

  test('Serial prints hello and echoes what you type', async ({ page }) => {
    await page.goto('/#/mcu?sketch=serial-hello');
    await page.getByRole('button', { name: 'Serial monitor' }).click();
    const log = page.getByLabel('Serial output');
    await expect(log).toContainText('Hello from the ATmega328P!');
    await page.getByLabel('Send to the sketch').fill('ping');
    await page.getByLabel('Send to the sketch').press('Enter');
    await expect(log).toContainText('You sent: ping');
    await page.getByRole('button', { name: 'Code', exact: true }).click();
    await expect(page.locator('.sim-strip .cm-content')).toContainText('Serial.begin(9600);');
  });

  test('Fade drives the LED in the parts tray with PWM on D6', async ({ page }) => {
    await page.goto('/#/mcu?sketch=fade');
    await expect(page.getByRole('list', { name: 'Parts wired to the board' })).toContainText('D6');
    await expect.poll(async () => (await pin(page, 'PD6'))?.pwm, { timeout: 4000 }).toBe(true);
  });

  test('Button: holding the button on D2 lights D13', async ({ page }) => {
    await page.goto('/#/mcu?sketch=button');
    const button = page.locator('wokwi-pushbutton');
    await expect(button).toBeVisible();
    await expect.poll(async () => (await pin(page, 'PB5'))?.high).toBe(false);
    await button.hover();
    await page.mouse.down();
    await expect.poll(async () => (await pin(page, 'PB5'))?.high).toBe(true);
    await page.mouse.up();
    await expect.poll(async () => (await pin(page, 'PB5'))?.high).toBe(false);
  });

  test('AnalogRead reports the potentiometer on A0', async ({ page }) => {
    await page.goto('/#/mcu?sketch=analog-read');
    await page.getByRole('button', { name: 'Serial monitor' }).click();
    // The knob starts in the middle: about half of 1023.
    await expect(page.getByLabel('Serial output')).toContainText(/A0 = 51\d/);
  });
});

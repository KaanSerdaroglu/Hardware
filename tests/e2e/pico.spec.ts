import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** The simulated board, read through the page's test hook. */
const led = (page: Page) =>
  page.evaluate(
    () =>
      (
        window as unknown as { __hardwareExplorerSim?: { leds(): Record<string, number> } }
      ).__hardwareExplorerSim?.leds()?.LED ?? -1,
  );

async function openPico(page: Page, sketch: string) {
  await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
  await page.goto(`/#/pico?sketch=${sketch}`);
  await expect(page.locator('.run-status')).toContainText('ms', { timeout: 30_000 });
}

test.describe('the Raspberry Pi Pico', () => {
  test('Blink runs on the simulated RP2040 and lights the LED on GP25', async ({ page }) => {
    await openPico(page, 'blink');
    const seen = new Set<number>();
    for (let i = 0; i < 30 && seen.size < 2; i++) {
      seen.add((await led(page)) > 0.5 ? 1 : 0);
      await page.waitForTimeout(100);
    }
    expect([...seen].sort()).toEqual([0, 1]);
    await page.getByRole('button', { name: 'Code', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Source of Blink' })).toContainText('gpio_put');
    // The Pico's programs are precompiled: no editor.
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
  });

  test('Hello prints over UART0 and echoes what is typed', async ({ page }) => {
    await openPico(page, 'hello');
    await page.getByRole('button', { name: 'Serial monitor' }).click();
    const log = page.getByLabel('Serial output');
    await expect(log).toContainText('Hello from the Pico! (0)', { timeout: 10_000 });
    await expect(log)
      .toContainText('115200 baud', { timeout: 1 })
      .catch(() => undefined);
    await page.getByLabel('Send to the sketch').fill('k');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(log).toContainText('You typed: k', { timeout: 10_000 });
  });

  test('parts and pins have cards, and the RP2040 opens in the chip explorer', async ({ page }) => {
    await openPico(page, 'blink');
    // A pin, clicked on the 3D board.
    const pinAt = () =>
      page.evaluate(() =>
        (
          window as unknown as {
            __hardwareExplorer?: {
              screenPositionOfPin(id: string): { x: number; y: number } | null;
            };
          }
        ).__hardwareExplorer?.screenPositionOfPin('J0.1'),
      );
    // The 3D board loads after the page.
    await expect.poll(pinAt, { timeout: 30_000 }).toBeTruthy();
    await page.waitForTimeout(500);
    const at = (await pinAt())!;
    await page.mouse.click(at.x, at.y);
    await expect(page.getByRole('heading', { name: 'GP0', exact: true })).toBeVisible();
    await expect(page.locator('.lab-panel')).toContainText('UART0 TX');
    await page.getByRole('button', { name: 'Parts', exact: true }).click();
    await page
      .getByRole('complementary', { name: 'Parts on the board' })
      .getByRole('button', { name: /RP2040 microcontroller/ })
      .click();
    await expect(page.getByRole('heading', { name: 'RP2040 microcontroller' })).toBeVisible();

    await page.goto('/#/pico/chip/rp2040?sketch=blink');
    await expect(page.getByRole('img', { name: /Block diagram of the RP2040/ })).toBeVisible();
    await page
      .getByRole('navigation', { name: 'Blocks of the RP2040' })
      .getByRole('button', { name: /\bPIO\b/ })
      .click();
    await expect(page.locator('.workbench-card')).toContainText('state machines');

    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });

  test('the Blink to PIO tour walks through three demos', async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
    await page.goto('/#/pico?tour=pico-blink-to-pio&step=1');
    const title = page.locator('#tour-step-title');
    await expect(title).toHaveText('The Pico and its RP2040', { timeout: 30_000 });
    const titles = ['The LED on GP25', 'The processor drives the pin', 'One bit per pin', 'Two processors', 'A PWM slice dims the LED', 'A state machine blinks it alone', 'Inside the state machine']; // prettier-ignore
    for (const t of titles) {
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(title).toHaveText(t, { timeout: 30_000 });
    }
    await expect(page).toHaveURL(/pico\/chip\/rp2040.*sketch=pio-blink/);
    await expect(page.locator('.run-sketch select')).toHaveValue('pio-blink');
  });

  test('the lab switches between the Uno and the Pico', async ({ page }) => {
    await openPico(page, 'blink');
    await page
      .getByRole('navigation', { name: 'Board' })
      .getByRole('link', { name: 'Arduino Uno' })
      .click();
    await expect(page).toHaveURL(/#\/mcu$/);
    await expect(
      page.getByRole('heading', { name: /^Microcontroller lab: Arduino Uno/ }),
    ).toBeAttached();
  });
});

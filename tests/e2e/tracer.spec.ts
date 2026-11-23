import { expect, test } from '@playwright/test';

test.describe('live tracer', () => {
  test('Blink lights Timer0, Port B and the interrupts block, with live registers', async ({
    page,
  }) => {
    await page.goto('/#/mcu/chip/atmega328p?sketch=blink&block=timer0');
    await expect(page.locator('.run-status')).toContainText('running');
    // Timer0 overflows about 976 times a second, so it is active in nearly every frame.
    await expect(page.locator('[data-block="timer0"]')).toHaveClass(/sim-active/);
    await expect(page.locator('[data-block="interrupts"] .chip-block-vector')).toHaveText(
      'TIMER0_OVF',
    );
    await expect(page.locator('[data-block="port-b"]')).toHaveClass(/sim-(on|active)/);
    await expect(page.locator('[data-block="spi"]')).not.toHaveClass(/sim-(on|active)/);
    // The block list shows the same states as dots.
    await expect(
      page.getByRole('button', { name: /Timer\/Counter0/ }).locator('.sim-dot'),
    ).toHaveClass(/active/);
    // Live value of TCNT0 in the block card, and in its register view.
    const card = page.getByRole('complementary', { name: 'Selected block' });
    await expect(card.getByRole('button', { name: /TCNT0/ }).locator('.register-live')).toHaveText(
      /^0x[0-9A-F]{2}$/,
    );
    await card.getByRole('button', { name: /TCCR0B/ }).click();
    await expect(card.getByText('Now').locator('xpath=following-sibling::dd[1]')).toHaveText(
      '0x03',
    );
  });

  test('Events: rates per second, and pause on the next ADC conversion', async ({ page }) => {
    await page.goto('/#/mcu?sketch=analog-read');
    await expect(page.locator('.run-status')).toContainText('running');
    await page.getByRole('button', { name: 'Events' }).click();
    const row = page.getByRole('row', { name: /TIMER0_OVF/ });
    await expect(row).toContainText(/9[6-9]\d/);
    await page.getByLabel(/Pause on/).selectOption('ADC');
    await expect(page.locator('.run-status')).toContainText('paused', { timeout: 5000 });
    await expect(page.getByText(/Paused on ADC at/)).toBeVisible();
  });

  test('Logic analyser: the demo pin, a pin added from a card, and its frequency', async ({
    page,
  }) => {
    await page.goto('/#/mcu?sketch=fade');
    await page.getByRole('button', { name: 'Logic analyser', exact: true }).click();
    const row = page.locator('.analyser-row', { hasText: 'PD6' });
    await expect(row).toBeVisible();
    await page.getByRole('button', { name: '10 ms' }).click();
    await expect(row.locator('.analyser-stats')).toContainText(/97\d\.\d Hz/, { timeout: 5000 });
    // Add D13 from its pin card.
    await page.goto('/#/mcu?sketch=fade&pin=IOH.6');
    await page.getByRole('button', { name: 'Add to logic analyser' }).click();
    await page.getByRole('button', { name: 'Logic analyser', exact: true }).click();
    await expect(page.locator('.analyser-row', { hasText: 'PB5' })).toBeVisible();
  });
  test('AnalogRead reads its potentiometer even when opened on the chip page', async ({ page }) => {
    await page.goto('/#/mcu/chip/atmega328p?sketch=analog-read');
    await page.getByRole('button', { name: 'Serial monitor' }).click();
    await expect(page.getByLabel('Serial output')).toContainText(/A0 = 51\d/);
  });
});

import { expect, test } from '@playwright/test';

type Point = { x: number; y: number };
type Api = { screenPositionOf: (refdes: string) => Point | null };

test.describe('chip explorer', () => {
  test('opens from the 3D board: click the chip, then click it again', async ({ page }) => {
    await page.goto('/#/mcu');
    await expect(page.locator('.viewport canvas')).toBeVisible();
    await page.waitForFunction(
      () =>
        'screenPositionOf' in
        ((window as unknown as { __hardwareExplorer?: Api }).__hardwareExplorer ?? {}),
    );
    await page.waitForTimeout(800);
    const pos = await page.evaluate(() =>
      (window as unknown as { __hardwareExplorer: Api }).__hardwareExplorer.screenPositionOf('ZU4'),
    );
    expect(pos).not.toBeNull();

    await page.mouse.click(pos!.x, pos!.y);
    await expect(
      page.getByRole('heading', { level: 2, name: 'ATmega328P microcontroller' }),
    ).toBeVisible();
    await page.mouse.move(pos!.x + 1, pos!.y + 1);
    await expect(page.locator('.viewport-tip')).toContainText('click again to look inside');

    await page.mouse.click(pos!.x, pos!.y);
    await expect(page).toHaveURL(/#\/mcu\/chip\/atmega328p$/);
    await expect(page.getByRole('heading', { name: 'Inside the ATmega328P' })).toBeVisible();
    await expect(page.locator('.chip-block')).toHaveCount(17);
  });

  test('walks from a block to a register to a bit', async ({ page }) => {
    await page.goto('/#/mcu/chip/atmega328p');
    await page.locator('[data-block="adc"]').click();
    const card = page.getByRole('complementary', { name: 'Selected block' });
    await expect(
      card.getByRole('heading', { level: 2, name: 'Analog-to-digital converter' }),
    ).toBeVisible();
    // The block's pins light up on the chip's edge.
    await expect(page.locator('[data-pin="23"]')).toHaveClass(/lit/);

    await card.getByRole('button', { name: /ADMUX/ }).click();
    await expect(card.getByRole('heading', { level: 2, name: 'ADMUX' })).toBeVisible();
    await expect(page).toHaveURL(/register=admux/);
    await page.locator('.bit-cell', { hasText: 'ADLAR' }).click();
    await expect(page.locator('.bit-list li.selected')).toContainText('Left adjust result');

    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/block=adc/);
  });

  test('cites the datasheet: hosted schematic in the viewer, Microchip PDF at its page', async ({
    page,
  }) => {
    await page.goto('/#/mcu/chip/atmega328p?register=tccr0a');
    const sources = page.getByRole('region', { name: 'Sources' });
    const link = sources.getByRole('link', { name: /page 113/ });
    await expect(link).toHaveAttribute('href', /DS40002061B\.pdf#page=113$/);

    // A chip pin's wiring cites Arduino's schematic, which opens in the app's viewer.
    await page.goto('/#/mcu/chip/atmega328p?pin=19');
    await page
      .getByRole('region', { name: 'Sources' })
      .getByRole('button', { name: /schematic, page 1/ })
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('.quote-mark').first()).toBeVisible({ timeout: 15_000 });
  });

  test('goes from a chip pin to the header pin on the board', async ({ page }) => {
    await page.goto('/#/mcu/chip/atmega328p');
    await page.locator('[data-pin="19"]').click();
    const card = page.getByRole('complementary', { name: 'Selected block' });
    await expect(card.getByRole('heading', { level: 2, name: 'PB5' })).toBeVisible();
    await card.getByRole('link', { name: /D13 on IOH/ }).click();
    await expect(page).toHaveURL(/#\/mcu\?pin=IOH\.6$/);
    await expect(page.getByRole('heading', { level: 2, name: 'D13' })).toBeVisible();
  });

  test('prefills Ask from a block', async ({ page }) => {
    await page.goto('/#/mcu/chip/atmega328p?block=usart0');
    await page.getByRole('link', { name: 'Ask about this block' }).click();
    await expect(page).toHaveURL(/#\/ask\?q=/);
    await expect(page.getByRole('searchbox')).toHaveValue(
      'What does the USART0 in the ATmega328P do?',
    );
  });

  test('keeps the page from scrolling sideways on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/mcu/chip/atmega328p?block=timer1');
    await expect(page.getByRole('heading', { level: 2, name: 'Timer/Counter1' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('the logic lab on an FPGA', () => {
  test('the counter is placed and routed on an iCE40 HX1K, with its pins and resources', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto('/#/logic?module=counter');
    await expect(page.locator('.logic-circuit-paper')).toHaveAttribute('data-ready', 'true', {
      timeout: 60_000,
    });
    await page.getByRole('button', { name: 'On an FPGA' }).click();
    await page.getByRole('button', { name: 'Place on the FPGA' }).click();
    await expect(page.locator('.fpga-status')).toContainText('Placed and routed', {
      timeout: 120_000,
    });

    const use = page.getByRole('table', { name: 'What it uses' });
    await expect(use.getByRole('row', { name: /Logic cells/ })).toContainText('1280');
    await expect(use.getByRole('row', { name: /I\/O cells/ })).toContainText('96');
    // clk, reset and the four bits of count, each on a real TQ144 pin.
    const pins = page.getByRole('table', { name: 'Where the ports went' });
    await expect(pins.getByRole('row')).toHaveCount(7);
    for (const cell of await pins.locator('td').allTextContents())
      expect(Number(cell)).toBeGreaterThan(0);
    await expect(page.locator('.fpga-panel')).toContainText(
      /The clock clk can run at up to [\d.]+ MHz/,
    );
    await expect(page.locator('.fpga-fabric canvas')).toBeVisible();

    const { violations } = await new AxeBuilder({ page })
      .include('.logic-strip')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });

  test('a module without a clock is placed too, with no clock speed to report', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto('/#/logic?module=gates');
    await expect(page.locator('.logic-circuit-paper')).toHaveAttribute('data-ready', 'true', {
      timeout: 60_000,
    });
    await page.getByRole('button', { name: 'On an FPGA' }).click();
    await page.getByRole('button', { name: 'Place on the FPGA' }).click();
    await expect(page.locator('.fpga-status')).toContainText('Placed and routed', {
      timeout: 120_000,
    });
    await expect(page.getByRole('table', { name: 'Where the ports went' })).toContainText('y_xor');
    await expect(page.locator('.fpga-panel')).not.toContainText('can run at up to');
  });
});

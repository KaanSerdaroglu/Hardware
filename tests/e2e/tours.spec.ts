import { expect, test, type Page } from '@playwright/test';

const panel = (page: Page) =>
  page.getByRole('complementary').filter({ has: page.locator('.tour-panel') });

/** Clicks Next until the last step, waiting for each step's actions; runs `onStep` per step. */
async function walk(page: Page, steps: number, onStep?: (n: number) => Promise<void>) {
  for (let n = 1; n <= steps; n++) {
    await expect(page.locator('.tour-panel .part-kind')).toContainText(`step ${n} of ${steps}`);
    await onStep?.(n);
    if (n < steps) {
      const next = page.getByRole('button', { name: 'Next' });
      await expect(next).toBeEnabled({ timeout: 15_000 });
      await next.click();
    }
  }
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.locator('.tour-panel')).toHaveCount(0);
  await expect(page).not.toHaveURL(/tour=/);
  // A tour that ends in the lab (not on the chip page) goes back to the tour list.
  if (/#\/(mcu|pico)(\?|$)/.test(page.url()))
    await expect(page.getByRole('complementary', { name: 'Tours' })).toBeVisible();
}

test.describe('guided tours', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
  });

  test('Blink runs end to end, line by line', async ({ page }) => {
    await page.goto('/#/mcu?tour=blink&step=1');
    await walk(page, 8, async (n) => {
      if (n === 4) {
        // pinMode(): stopped at line 10, and the box says DDRB changed.
        await expect(page.locator('.code-lines li.current')).toContainText('}');
        await expect(page.locator('.line-did')).toContainText('DDRB');
        await expect(page.locator('.line-did')).toContainText('DDB5 0 → 1');
      }
      // delay(1000): the Events tab shows Timer0's overflow routine running.
      if (n === 6) await expect(page.getByRole('row', { name: /TIMER0_OVF/ })).toBeVisible();
    });
  });

  test('Fade runs end to end', async ({ page }) => {
    await page.goto('/#/mcu?tour=fade&step=1');
    await walk(page, 6, async (n) => {
      if (n === 4) await expect(page.locator('.line-did')).toContainText('OCR0A');
    });
  });

  test('Read a sensor waits for the knob to turn', async ({ page }) => {
    await page.goto('/#/mcu?tour=read-a-sensor&step=1');
    await walk(page, 6, async (n) => {
      if (n === 6) {
        await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible();
        await expect(page.locator('.tour-status')).toContainText('Turn the knob');
        await page.locator('wokwi-potentiometer input').fill('1000');
        await expect(page.locator('.tour-status')).toContainText('Done');
        await expect(page.getByLabel('Serial output')).toContainText(/A0 = (9[5-9]\d|10[0-2]\d)/);
      }
    });
  });

  test('Hello Serial waits for a typed line and echoes it', async ({ page }) => {
    await page.goto('/#/mcu?tour=hello-serial&step=1');
    await walk(page, 6, async (n) => {
      if (n === 5) {
        await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
        await page.getByLabel('Send to the sketch').fill('hello');
        await page.getByLabel('Send to the sketch').press('Enter');
        await expect(page.getByLabel('Serial output')).toContainText('You sent: hello');
      }
    });
  });

  test('a tour can be left and found again, and suggestions turned off', async ({ page }) => {
    await page.goto('/#/tours');
    await expect(page.getByRole('heading', { name: 'Tours and lessons' })).toBeVisible();
    const lists = page.locator('.tour-list');
    await expect(lists.nth(0).getByRole('listitem')).toHaveCount(5);
    await expect(lists.nth(1).getByRole('listitem')).toHaveCount(3);
    await page.getByRole('button', { name: 'Off' }).click();
    await page.goto('/#/mcu/chip/atmega328p?block=timer0');
    await expect(page.getByRole('link', { name: 'Take the Fade tour' })).toHaveCount(0);
    await page.goto('/#/tours');
    await page.getByRole('link', { name: 'Blink', exact: true }).click();
    await expect(panel(page)).toContainText('The L LED');
    await page.getByRole('button', { name: 'Exit the tour', exact: true }).click();
    await expect(page.locator('.tour-panel')).toHaveCount(0);
  });
});

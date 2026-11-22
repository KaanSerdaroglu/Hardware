import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const paper = (page: Page) => page.locator('.logic-circuit-paper');
const verdict = (page: Page) => page.locator('.logic-compare-verdict');
const progress = (page: Page) => page.locator('.lesson-progress');

async function open(page: Page, lesson: string) {
  await page.goto(`/#/logic?lesson=${lesson}`);
  await expect(paper(page)).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
}

async function compare(page: Page) {
  await page.getByRole('button', { name: 'Compare with the chip' }).click();
  await expect(verdict(page)).toBeVisible({ timeout: 30_000 });
}

/** Replaces the code with the solution (after confirming) and builds it. */
async function useSolution(page: Page) {
  await page.getByRole('button', { name: 'Show a solution' }).click();
  await page.getByRole('button', { name: 'Replace it' }).click();
  await paper(page).evaluate((el: HTMLElement) => (el.dataset.ready = 'stale'));
  await page.getByRole('button', { name: 'Build', exact: true }).click();
  await expect(paper(page)).toHaveAttribute('data-ready', 'true', { timeout: 10_000 });
}

test.describe('build-the-peripheral lessons', () => {
  test('counter: the skeleton differs from Timer0, the solution matches and completes the lesson', async ({
    page,
  }) => {
    await open(page, 'counter');
    await expect(progress(page)).toHaveText('Not matched yet.');
    await compare(page);
    await expect(verdict(page)).toHaveText(/^Differs at tick 1: count is 0 here, 1 on the chip\./);
    await expect(page.locator('.logic-compare-context')).toContainText('Timer0 in Blink');
    await useSolution(page);
    await compare(page);
    await expect(verdict(page)).toHaveText('Matches the chip for all 512 ticks.');
    await expect(progress(page)).toHaveText('Done: your module matches the real block.');
    // The list shows the tick, and it is still there after a reload.
    await page.reload();
    await expect(page.getByRole('link', { name: /Build Timer0’s counter \(done\)/ })).toBeVisible();
  });

  test('PWM: two windows at different duty values complete the lesson', async ({ page }) => {
    await open(page, 'pwm');
    await useSolution(page);
    await compare(page);
    await expect(verdict(page)).toHaveText('Matches the chip for all 768 ticks.');
    const first = await page.locator('.logic-compare-context').textContent();
    await expect(progress(page)).toHaveText('1 of 2 matching windows.');
    await compare(page);
    await expect(page.locator('.logic-compare-context')).not.toHaveText(first!);
    await expect(progress(page)).toHaveText('Done: your module matches the real block.');
  });

  test('shift register: both bytes of "Hi", with the drawn waveform labelled as drawn', async ({
    page,
  }) => {
    await open(page, 'shift-register');
    await compare(page);
    await expect(verdict(page)).toHaveText(/^Differs at tick 1: sck is 0 here, 1 on the chip\./);
    await useSolution(page);
    await compare(page);
    await expect(page.locator('.logic-compare-context')).toContainText(
      'Drawn from the byte and the SPI settings',
    );
    await compare(page);
    await expect(verdict(page)).toHaveText('Matches the chip for all 17 ticks.');
    await expect(progress(page)).toHaveText('Done: your module matches the real block.');
  });

  test('wrong ports are named instead of compared', async ({ page }) => {
    await open(page, 'counter');
    await page.locator('.cm-content').click();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('module m(input clk, output y);\n  assign y = clk;\nendmodule\n');
    await page.getByRole('button', { name: 'Build', exact: true }).click();
    await expect(page.locator('.logic-status')).toContainText('Built in');
    await page.getByRole('button', { name: 'Compare with the chip' }).click();
    await expect(page.locator('.logic-compare-verdict')).toContainText(
      'The module needs an input called reset.',
    );
    await expect(page.locator('.logic-compare-verdict')).toContainText(
      'The module needs an output called count [7:0].',
    );
  });

  test('steps, hints and the solution prompt work from the keyboard', async ({ page }) => {
    await open(page, 'counter');
    await expect(page.getByText('Step 1 of 5')).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Step 2 of 5')).toBeVisible();
    await page.getByRole('button', { name: /Show a hint/ }).click();
    await expect(page.locator('.lesson-hints li')).toHaveCount(1);
    await page.getByRole('button', { name: 'Show a solution' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('.cm-content')).toContainText('TODO');
  });

  test('the tours page lists the lessons', async ({ page }) => {
    await page.goto('/#/tours');
    await page.getByRole('link', { name: 'Build the SPI shift register' }).click();
    await expect(page).toHaveURL(/logic\?lesson=shift-register/);
  });

  test('a lesson page with a comparison has no WCAG 2.1 A/AA violations', async ({ page }) => {
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, 'pwm');
      await compare(page);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        violations.map(
          (v) =>
            `${v.id}: ${v.nodes
              .map((n) => n.target.join(' '))
              .slice(0, 3)
              .join(', ')}`,
        ),
        scheme,
      ).toEqual([]);
    }
  });
});

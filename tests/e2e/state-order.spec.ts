import { expect, test, type Page } from '@playwright/test';

/**
 * Features must stay reachable whatever order they were used in: a running sketch, a tour, a
 * reload or Back must not leave the page in a state the learner can't see or leave.
 */

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function startTour(page: Page, title: string) {
  await btn(page, 'Tours').click();
  await page.getByRole('link', { name: title, exact: true }).click();
  await expect(page.locator('.tour-panel')).toBeVisible({ timeout: 15_000 });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
});

test.describe('while a sketch runs', () => {
  test('the sketch picker loads the chosen demo', async ({ page }) => {
    await page.goto('/#/mcu?sketch=blink');
    await expect(page.locator('.run-status')).toContainText('running');
    await page.locator('.run-sketch select').selectOption('fade');
    await expect(page.locator('.run-sketch select')).toHaveValue('fade');
    await expect(page.getByRole('list', { name: 'Parts wired to the board' })).toContainText('D6');
  });

  test('a tour from the tour list starts', async ({ page }) => {
    await page.goto('/#/mcu?sketch=blink');
    await expect(page.locator('.run-status')).toContainText('running');
    await startTour(page, 'Blink');
    await expect(page.locator('.tour-panel .part-kind')).toContainText('step 1 of 8');
  });
});

test.describe('tours', () => {
  test('× on a tour step ends the tour, and the code is editable again', async ({ page }) => {
    await page.goto('/#/mcu?tour=blink&step=1');
    await expect(page.locator('.tour-panel')).toBeVisible();
    await expect(page.locator('.sim-strip')).toContainText('Editing is off during a tour.');
    await page.getByRole('button', { name: 'Close and exit the tour' }).click();
    await expect(page).not.toHaveURL(/tour=/);
    await expect(page.getByRole('button', { name: 'Save and run' })).toBeVisible();
  });

  test('Escape never hides a running tour', async ({ page }) => {
    await page.goto('/#/mcu?tour=blink&step=1');
    await expect(page.locator('.tour-panel')).toBeVisible();
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
    await expect(page.locator('.tour-panel')).toBeVisible();
  });

  test('a part picked during a tour shows its card, with the way back', async ({ page }) => {
    await page.goto('/#/mcu?tour=blink&step=1');
    await expect(page.locator('.tour-panel')).toBeVisible();
    await btn(page, 'Parts').click();
    await page.getByRole('button', { name: /Reset button/ }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Reset button' })).toBeVisible();
    const bar = page.locator('.tour-bar');
    await expect(bar).toContainText('The Blink tour is on, at step 1 of 8.');
    await bar.getByRole('button', { name: 'Back to the tour' }).click();
    await expect(page.locator('.tour-panel .part-kind')).toContainText('step 1 of 8');
  });

  test('the tour list is reachable during a tour, and Escape goes back', async ({ page }) => {
    await page.goto('/#/mcu?tour=blink&step=1');
    await expect(page.locator('.tour-panel')).toBeVisible();
    await btn(page, 'Tours').click();
    await expect(page.getByRole('heading', { name: 'Tours of the Uno' })).toBeVisible();
    await expect(page.locator('.tour-bar')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.tour-panel')).toBeVisible();
  });

  test('a reload part-way through catches up, and Next works', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/#/mcu?tour=blink&step=1');
    for (let n = 2; n <= 4; n++) {
      const next = btn(page, 'Next');
      await expect(next).toBeEnabled({ timeout: 15_000 });
      await next.click();
      await expect(page.locator('.tour-panel .part-kind')).toContainText(`step ${n} of 8`);
    }
    await page.reload();
    await expect(page.locator('.tour-panel .part-kind')).toContainText('step 4 of 8');
    await expect(btn(page, 'Next')).toBeEnabled({ timeout: 20_000 });
    // Stopped where step 4 expects, with the change it talks about.
    await expect(page.locator('.line-did')).toContainText('DDRB');
  });

  test('a link to a later step loads the demo first', async ({ page }) => {
    await page.goto('/#/mcu?tour=blink&step=3');
    await expect(btn(page, 'Next')).toBeEnabled({ timeout: 20_000 });
    await expect(page.locator('.run-sketch select')).toHaveValue('blink');
  });

  test('Back after leaving a tour does not walk back into it', async ({ page }) => {
    await page.goto('/#/mcu?sketch=blink');
    await btn(page, 'Pause').click();
    await startTour(page, 'Blink');
    const next = btn(page, 'Next');
    await expect(next).toBeEnabled({ timeout: 15_000 });
    await next.click();
    await expect(page.locator('.tour-panel .part-kind')).toContainText('step 2 of 8');
    await page.getByRole('button', { name: 'Exit the tour', exact: true }).click();
    await expect(page).not.toHaveURL(/tour=/);
    await page.goBack();
    await expect(page).not.toHaveURL(/tour=/);
  });

  test('switching boards during a tour asks first, and opens nothing afterwards', async ({
    page,
  }) => {
    await page.goto('/#/mcu?tour=blink&step=1');
    await expect(page.locator('.tour-panel')).toBeVisible();
    const pico = page.getByRole('navigation', { name: 'Board' }).getByRole('link', {
      name: 'Raspberry Pi Pico',
    });
    // Beside the tour panel at this width, the board switch is in the ⋯ menu.
    const more = page.getByRole('button', { name: 'More simulation controls' });
    const reveal = async () => {
      if ((await more.isVisible()) && !(await pico.isVisible())) await more.click();
    };
    await reveal();
    page.once('dialog', (d) => void d.dismiss());
    await pico.click();
    await expect(page).toHaveURL(/#\/mcu\?.*tour=blink/);
    await expect(page.locator('.tour-panel')).toBeVisible();
    await reveal();
    page.once('dialog', (d) => void d.accept());
    await pico.click();
    await expect(page).toHaveURL(/#\/pico$/);
    await expect(page.locator('.lab-panel')).toHaveCount(0);
  });
});

test.describe('the sketch picker', () => {
  test('says My sketch while it is open, and the running demo brings its code back', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        'hardware-explorer:my-sketch',
        JSON.stringify({ source: 'void setup() {}\nvoid loop() {}\n', basedOn: 'blink' }),
      ),
    );
    await page.goto('/#/mcu?sketch=blink');
    await expect(page.locator('.run-status')).toContainText('running');
    const picker = page.locator('.run-sketch select');
    await picker.selectOption('__mine__');
    await expect(picker).toHaveValue('__mine__');
    await expect(page.locator('.sim-strip .cm-content')).toContainText('void loop() {}');
    await picker.selectOption('blink');
    await expect(picker).toHaveValue('blink');
    await expect(page.locator('.sim-strip .cm-content')).toContainText('delay(1000);');
  });

  test('stays in the run bar beside an open panel on a wide screen', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/mcu?sketch=blink&part=atmega328p');
    await expect(page.locator('.lab-panel')).toBeVisible();
    await expect(page.locator('.run-sketch select')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Board' })).toBeVisible();
  });
});

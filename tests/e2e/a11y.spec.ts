import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** Every main view, in the states a learner sees most: empty, selected, running, in a tour. */
const PAGES = [
  '/',
  '/tours',
  '/logic',
  '/logic?module=counter',
  '/logic?module=adder',
  '/licences',
  '/mcu',
  '/mcu?part=atmega328p',
  '/mcu?pin=IOH.6&sketch=blink',
  '/mcu?sketch=fade',
  '/mcu/chip/atmega328p?block=timer0',
  '/mcu/chip/atmega328p?register=tccr0b&sketch=blink',
  '/mcu/chip/atmega328p?view=pinout&pin=19',
  '/mcu?tour=blink&step=4',
  '/circuits',
  '/circuits?lesson=serial-wires&step=1',
  '/circuits?lesson=button-pull&step=1',
];

for (const path of PAGES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`${path} (${scheme}) has no WCAG 2.1 A/AA violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
      await page.goto(`/#${path}`);
      if (path.startsWith('/logic'))
        await expect(page.locator('.logic-circuit-paper')).toHaveAttribute('data-ready', 'true', {
          timeout: 60_000,
        });
      await page.waitForTimeout(1500);
      const { violations, passes } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      const report = violations.map(
        (v) =>
          `${v.id} (${v.impact}): ${v.help}\n${v.nodes
            .slice(0, 5)
            .map((n) => `  ${n.target.join(' ')}: ${n.failureSummary?.split('\n')[1] ?? ''}`)
            .join('\n')}`,
      );
      // A clean result only counts if axe actually checked the page.
      expect(passes.length).toBeGreaterThan(10);
      expect(report, report.join('\n\n')).toEqual([]);
    });
  }
}

// The lab with everything open: the parts drawer, the tour list and a tall code panel.
for (const scheme of ['light', 'dark'] as const) {
  test(`/mcu with its panels open (${scheme}) has no WCAG 2.1 A/AA violations`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));
    await page.goto('/#/mcu?sketch=blink');
    await page.getByRole('button', { name: 'Parts', exact: true }).click();
    await page.getByRole('button', { name: 'Tours', exact: true }).click();
    await page.getByRole('separator', { name: 'Code panel height' }).focus();
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(800);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
  });
}

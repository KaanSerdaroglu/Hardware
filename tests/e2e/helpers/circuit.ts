import type { Page } from '@playwright/test';

/** Open a tool with its native, keyboard-accessible disclosure control. */
export async function openCircuitTool(page: Page, title: string | RegExp, keyboard = false) {
  const tool = page.locator('.circuit-tool').filter({
    has: page.getByRole('heading', { name: title, exact: typeof title === 'string' }),
  });
  if ((await tool.getAttribute('open')) !== null) return;
  const summary = tool.locator(':scope > summary');
  if (keyboard) {
    await summary.focus();
    await summary.press('Enter');
  } else await summary.click();
}

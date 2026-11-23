import { openCircuitTool } from './helpers/circuit';
import { expect, test, type Page } from '@playwright/test';
import type { CircuitProject, TerminalRef } from '../../app/schemas/circuit';

type SceneApi = {
  ready(): boolean;
  cameraPosition(): number[];
  cameraTarget(): number[];
  cameraZoom(): number;
  cameraDirection(): number[];
  screenComponent(id: string): { x: number; y: number };
  screenTerminal(ref: TerminalRef): { x: number; y: number };
  componentPosition(id: string): number[];
  wireEndpoints(id: string): number[][];
};
declare global {
  interface Window {
    __circuitScene?: SceneApi;
  }
}
const saved = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem('hardware-explorer:circuit:v1')!) as CircuitProject,
  );
async function open(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/circuits');
  await page.waitForFunction(() => window.__circuitScene?.ready());
}
async function add(page: Page, kind: string) {
  await page.getByRole('combobox', { name: 'Component type', exact: true }).selectOption(kind);
  await page.getByRole('button', { name: 'Add component', exact: true }).click();
}
async function select(page: Page, name: string) {
  await page
    .getByRole('combobox', { name: 'Selected object', exact: true })
    .selectOption({ label: name });
}
async function clickTerminal(page: Page, ref: TerminalRef) {
  await page.locator('.circuit-stage').scrollIntoViewIfNeeded();
  const point = await page.evaluate((ref) => window.__circuitScene!.screenTerminal(ref), ref);
  await page.mouse.click(point.x, point.y);
}
async function dragComponent(page: Page, id: string, x: number, y: number) {
  await page.locator('.circuit-stage').scrollIntoViewIfNeeded();
  const point = await page.evaluate((id) => window.__circuitScene!.screenComponent(id), id);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + x, point.y + y, { steps: 8 });
  await page.mouse.up();
}

test('snaps every lead, drags an assembly with a cancellable preview, and preserves its wiring', async ({
  page,
}, testInfo) => {
  await open(page);
  await add(page, 'resistor');
  await page.getByRole('button', { name: 'Arrange', exact: true }).click();
  await page.getByRole('combobox', { name: 'Snap hole', exact: true }).selectOption('A1');
  await page.getByRole('button', { name: 'Preview insertion', exact: true }).click();
  await expect(page.locator('.circuit-stage')).toHaveAttribute('data-preview', 'true');
  expect((await saved(page)).insertions).toHaveLength(0);
  await page.getByRole('button', { name: 'Apply placement', exact: true }).click();
  const snapped = await saved(page);
  expect(snapped.insertions.map((i) => i.hole.terminal)).toEqual(['A1', 'A5']);
  await expect(page.getByRole('heading', { name: 'Placement checks', exact: true })).toHaveCount(0);
  await select(page, 'Virtual breadboard');
  await page.getByRole('button', { name: 'Top view', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => Math.abs(window.__circuitScene!.cameraPosition()[2]!)))
    .toBeLessThan(0.1);
  const camera = await page.evaluate(() => window.__circuitScene!.cameraPosition());
  await dragComponent(page, 'breadboard-1', 65, 25);
  await expect(page.locator('.circuit-stage')).toHaveAttribute('data-preview', 'true');
  expect(await saved(page)).toEqual(snapped);
  expect(await page.evaluate(() => window.__circuitScene!.cameraPosition())).toEqual(camera);
  await page.keyboard.press('Escape');
  await expect(page.locator('.circuit-stage')).toHaveAttribute('data-preview', 'false');
  await dragComponent(page, 'breadboard-1', 65, 25);
  await page.getByRole('button', { name: 'Apply placement', exact: true }).click();
  const moved = await saved(page);
  expect(moved.insertions).toEqual(snapped.insertions);
  expect(moved.components[1]!.pose.x).toBeGreaterThan(snapped.components[1]!.pose.x);
  expect(moved.components[2]!.pose).toEqual(snapped.components[2]!.pose);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await saved(page)).toEqual(snapped);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await saved(page)).toEqual(moved);
  await page.getByRole('button', { name: 'Rotate +90°', exact: true }).click();
  expect((await saved(page)).insertions).toEqual(snapped.insertions);
  await page.getByRole('button', { name: 'Fit circuit', exact: true }).click();
  await page.locator('.circuit-stage').screenshot({ path: testInfo.outputPath('assembly.png') });
  await page.getByRole('button', { name: 'Underside view', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__circuitScene!.cameraPosition()[1]))
    .toBeLessThan(0);
  await page.locator('.circuit-stage').screenshot({ path: testInfo.outputPath('underside.png') });
  const beforeReload = await saved(page);
  await page.reload();
  await page.waitForFunction(() => window.__circuitScene?.ready());
  expect(await saved(page)).toEqual(beforeReload);
});

test('wires actual picked terminals, reshapes a route and follows a moved Uno', async ({
  page,
}) => {
  await open(page);
  await add(page, 'uart');
  await page.getByRole('button', { name: 'Fit circuit', exact: true }).click();
  await page.getByRole('button', { name: 'Top view', exact: true }).click();
  await page.getByRole('button', { name: 'Wire', exact: true }).click();
  await openCircuitTool(page, /^Wires/);
  await page
    .getByRole('combobox', { name: 'From component', exact: true })
    .selectOption({ label: 'Arduino Uno' });
  const tx = await page
    .getByRole('combobox', { name: 'From terminal', exact: true })
    .locator('option')
    .filter({ hasText: /^D1 / })
    .getAttribute('value');
  const uartId = (await saved(page)).components.find((c) => c.kind === 'uart')!.id;
  await clickTerminal(page, { component: 'uno-1', terminal: tx! });
  await clickTerminal(page, { component: uartId, terminal: 'RX' });
  await expect(page.getByRole('button', { name: 'Connect terminals', exact: true })).toBeEnabled();
  expect((await saved(page)).wires).toHaveLength(0);
  await page.getByRole('button', { name: 'Connect terminals', exact: true }).click();
  const wired = await saved(page),
    wire = wired.wires[0]!;
  expect(wire.from).toEqual({ component: 'uno-1', terminal: tx });
  expect(wire.to).toEqual({ component: uartId, terminal: 'RX' });
  const before = await page.evaluate((id) => window.__circuitScene!.wireEndpoints(id), wire.id);
  await page.getByText('Wire routing', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Wire to reshape', exact: true }).selectOption(wire.id);
  await page.getByLabel('Bend X (mm)', { exact: true }).fill('45');
  await page.getByLabel('Bend Z (mm)', { exact: true }).fill('35');
  await page.getByRole('button', { name: 'Add bend point', exact: true }).click();
  expect((await saved(page)).wires[0]!.bends).toEqual([{ x: 45, z: 35 }]);
  await page
    .getByRole('combobox', { name: 'Edit component', exact: true })
    .selectOption({ label: 'Arduino Uno' });
  await page.getByLabel('X (mm)', { exact: true }).fill('-40');
  await page.getByLabel('Rotation (°)', { exact: true }).fill('90');
  await page.getByRole('button', { name: 'Save placement', exact: true }).click();
  const after = await page.evaluate((id) => window.__circuitScene!.wireEndpoints(id), wire.id);
  expect(after[0]).not.toEqual(before[0]);
  after[1]!.forEach((value, axis) => expect(value).toBeCloseTo(before[1]![axis]!, 8));
  expect((await saved(page)).wires[0]).toMatchObject({
    from: wire.from,
    to: wire.to,
    bends: [{ x: 45, z: 35 }],
  });
  await page.getByRole('button', { name: 'Disconnect selected wire', exact: true }).click();
  expect((await saved(page)).wires).toHaveLength(0);
});

test('failed fits and occupied holes keep the project unchanged and provide correction hints', async ({
  page,
}) => {
  await open(page);
  await add(page, 'resistor');
  await page.getByRole('button', { name: 'Arrange', exact: true }).click();
  await page.getByRole('combobox', { name: 'Snap hole', exact: true }).selectOption('A29');
  const before = await saved(page);
  await page.getByRole('button', { name: 'Preview insertion', exact: true }).click();
  await expect(
    page.getByText('Resistor 1: B does not align with a breadboard hole.', { exact: true }),
  ).toBeVisible();
  expect(await saved(page)).toEqual(before);
  await page.getByRole('combobox', { name: 'Snap hole', exact: true }).selectOption('A1');
  await page.getByRole('button', { name: 'Preview insertion', exact: true }).click();
  await page.getByRole('button', { name: 'Apply placement', exact: true }).click();
  await add(page, 'led');
  const snapped = await saved(page);
  await page.getByRole('button', { name: 'Preview insertion', exact: true }).click();
  await expect(
    page.getByText('Virtual breadboard · A1 is already occupied.', { exact: true }),
  ).toBeVisible();
  expect(await saved(page)).toEqual(snapped);
});

test('empty-space camera gestures leave the project unchanged and work below the assembly', async ({
  page,
}) => {
  await open(page);
  await add(page, 'junction');
  await page.getByRole('button', { name: 'Arrange', exact: true }).click();
  await page.getByRole('button', { name: 'Underside view', exact: true }).click();
  const project = await saved(page);
  await page.locator('.circuit-stage').scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.__circuitScene!.cameraPosition());
  const box = (await page.locator('.circuit-stage').boundingBox())!;
  await page.mouse.move(box.x + 25, box.y + 35);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 100, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => window.__circuitScene!.cameraPosition()))
    .not.toEqual(before);
  expect(await saved(page)).toEqual(project);
  await expect(page.locator('.circuit-stage')).toHaveAttribute('data-preview', 'false');
});

test('dragging a loose component onto the breadboard previews snapping all its leads', async ({
  page,
}) => {
  await open(page);
  await add(page, 'resistor');
  await page.getByRole('button', { name: 'Arrange', exact: true }).click();
  await page.getByRole('button', { name: 'Fit circuit', exact: true }).click();
  await page.getByRole('button', { name: 'Top view', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__circuitScene!.cameraDirection()[1]))
    .toBeLessThan(-0.999);
  await page.locator('.circuit-stage').scrollIntoViewIfNeeded();
  const resistor = (await saved(page)).components.find((c) => c.kind === 'resistor')!;
  const from = await page.evaluate((id) => window.__circuitScene!.screenComponent(id), resistor.id);
  const to = await page.evaluate(() =>
    window.__circuitScene!.screenTerminal({ component: 'breadboard-1', terminal: 'C8' }),
  );
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 20 });
  await page.mouse.up();
  await expect(
    page.getByText('Preview: snap all leads into the highlighted holes. Apply placement to save.', {
      exact: true,
    }),
  ).toBeVisible();
  expect((await saved(page)).insertions).toHaveLength(0);
  await page.getByRole('button', { name: 'Apply placement', exact: true }).click();
  expect((await saved(page)).insertions).toHaveLength(2);
  await expect(page.getByRole('heading', { name: 'Placement checks', exact: true })).toHaveCount(0);
});

test('graphics failure leaves the named component and connection controls usable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof original>
    ) {
      if (String(args[0]).startsWith('webgl')) return null;
      return original.apply(this, args);
    } as typeof original;
  });
  await page.goto('/#/circuits');
  await expect(
    page.getByText(/3D (graphics are unavailable|view could not be loaded)/),
  ).toBeVisible();
  await add(page, 'resistor');
  await expect(page.getByRole('heading', { name: 'Components (3)', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export project', exact: true })).toBeEnabled();
});

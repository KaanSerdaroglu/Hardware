import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseHex } from '../../app/lib/sim/hex';
import { CLOCK_HZ, Uno } from '../../app/lib/sim/uno';
import type { SketchManifest } from '../../app/schemas';

const root = resolve(__dirname, '../..');
const manifest = JSON.parse(
  readFileSync(resolve(root, 'content/sketches/manifest.json'), 'utf8'),
) as SketchManifest;

function demo(id: string) {
  const uno = new Uno(parseHex(readFileSync(resolve(root, `public/sketches/${id}.hex`), 'utf8')));
  uno.setLines(manifest.sketches.find((s) => s.id === id)!.lines);
  /** Steps one line; returns the line it stopped on and the chip time it took. */
  const stepLine = () => {
    const before = uno.timeMs;
    uno.armLineStep();
    let tripped: string | null = null;
    while (!tripped) tripped = uno.run(CLOCK_HZ);
    return { line: Number(tripped.split(':')[1]), ms: uno.timeMs - before };
  };
  return { uno, stepLine };
}

describe('line-by-line stepping', () => {
  it('walks Blink through setup() and two turns of loop(), in source order', () => {
    const { stepLine } = demo('blink');
    const lines = Array.from({ length: 13 }, () => stepLine().line);
    expect(lines).toEqual([9, 10, 13, 14, 15, 16, 17, 13, 14, 15, 16, 17, 13]);
  });

  it('runs a call such as delay(1000) through as one step', () => {
    const { stepLine } = demo('blink');
    for (let i = 0; i < 4; i++) stepLine(); // to line 14, the first delay(1000)
    const delay = stepLine(); // delay(1000) → line 15
    expect(delay.line).toBe(15);
    expect(delay.ms).toBeGreaterThan(999);
    expect(delay.ms).toBeLessThan(1001);
  });

  it('stops at a breakpoint each time the line comes round', () => {
    const { uno } = demo('blink');
    uno.setBreakpoints([15]);
    const stops: number[] = [];
    for (let i = 0; i < 3; i++) {
      let tripped: string | null = null;
      while (!tripped) tripped = uno.run(CLOCK_HZ / 10);
      expect(tripped).toBe('line:15');
      stops.push(Math.round(uno.timeMs));
    }
    // Line 15 comes round every 2 s, after the first second.
    expect(stops.map((t) => Math.round(t / 1000))).toEqual([1, 3, 5]);
  });

  it('does not change what the program does', () => {
    const { uno } = demo('blink');
    uno.run(CLOCK_HZ * 1.5);
    expect(uno.frame().line).toBe(16); // in the second delay of the first loop()
  });
});

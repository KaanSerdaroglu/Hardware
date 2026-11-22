// @vitest-environment node
import { readFileSync } from 'node:fs';
import { runYosys } from '@yowasp/yosys';
import { HeadlessCircuit } from 'digitaljs';
import { describe, expect, test } from 'vitest';
import { LogicRun, prepareCircuit, type DjsCircuitLike } from '../../app/lib/logic/circuit';
import {
  compareRows,
  driveLearner,
  portProblems,
  recordChip,
  type LessonKind,
} from '../../app/lib/logic/lessons/compare';
import { synthesize, type RunYosys } from '../../app/lib/logic/synth';
import { parseHex } from '../../app/lib/sim/hex';
import { Uno } from '../../app/lib/sim/uno';

const LESSONS: [string, LessonKind, string, number][] = [
  // lesson, kind, demo sketch, windows that must match
  ['counter', 'timer0-count', 'blink', 2],
  ['pwm', 'timer0-pwm', 'fade', 2],
  ['shift-register', 'spi-byte', 'spi-send', 2],
];

async function learner(lesson: string, file: 'solution' | 'skeleton') {
  const source = readFileSync(`content/logic/lessons/${lesson}/${file}.v`, 'utf8');
  const r = await synthesize(runYosys as RunYosys, source);
  if (!r.ok) throw new Error(r.log);
  const { circuit, ports } = prepareCircuit(r.circuit);
  return new LogicRun(new HeadlessCircuit(circuit) as unknown as DjsCircuitLike, ports);
}

const chip = (sketch: string) =>
  new Uno(parseHex(readFileSync(`public/sketches/${sketch}.hex`, 'utf8')));

describe('lesson solutions match the real blocks in avr8js', { timeout: 120_000 }, () => {
  for (const [lesson, kind, sketch, windows] of LESSONS) {
    test(`${lesson}: the solution matches ${sketch} for ${windows} windows`, async () => {
      const run = await learner(lesson, 'solution');
      expect(portProblems(kind, run.ports)).toEqual([]);
      const uno = chip(sketch);
      const seen = new Set<number | undefined>();
      for (let w = 0; w < windows; w++) {
        const window = recordChip(kind, uno);
        const result = compareRows(kind, window, driveLearner(kind, run, window));
        expect(result.differences.slice(0, 3), `${lesson} window ${w}`).toEqual([]);
        seen.add(window.duty ?? window.byte);
        // Fade changes the brightness every 30 ms; move on so the next window has another.
        if (kind === 'timer0-pwm') uno.run(16_000 * 40);
      }
      if (kind !== 'timer0-count') expect(seen.size, 'two different duty values or bytes').toBe(2);
    });

    test(`${lesson}: the untouched skeleton builds but does not match`, async () => {
      const run = await learner(lesson, 'skeleton');
      expect(portProblems(kind, run.ports)).toEqual([]);
      const window = recordChip(kind, chip(sketch));
      expect(compareRows(kind, window, driveLearner(kind, run, window)).match).toBe(false);
    });
  }

  test('the SPI window is the byte "H" drawn per the datasheet: 16 half clocks, MSB first', () => {
    const w = recordChip('spi-byte', chip('spi-send'));
    expect(w.byte).toBe(0x48);
    expect(w.drawn).toBe(true);
    expect(w.cyclesPerTick).toBe(2); // fosc/4: an SCK period is 4 cycles
    expect(w.rows.filter((_, k) => k % 2 === 0 && k < 16).map((r) => r.mosi)).toEqual([
      0, 1, 0, 0, 1, 0, 0, 0,
    ]);
    expect(w.rows.at(-1)).toMatchObject({ done: 1 });
  });

  test('a module with the wrong ports is told what to change', async () => {
    const run = await learner('counter', 'solution');
    expect(portProblems('timer0-pwm', run.ports)).toEqual([
      'The module needs an input called duty [7:0].',
      'The module needs an output called pwm.',
    ]);
  });
});

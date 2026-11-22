import type { LogicRun, Port } from '../circuit';
import type { Uno } from '../../sim/uno';
import {
  recordSpiByte,
  recordTimer0Count,
  recordTimer0Pwm,
  type ChipWindow,
  type Row,
} from './chip';

export type LessonKind = 'timer0-count' | 'timer0-pwm' | 'spi-byte';

/** The ports a lesson's module must have, so its signals can be lined up with the chip's. */
export const LESSON_PORTS: Record<LessonKind, { name: string; dir: 'in' | 'out'; bits: number }[]> =
  {
    'timer0-count': [
      { name: 'clk', dir: 'in', bits: 1 },
      { name: 'reset', dir: 'in', bits: 1 },
      { name: 'count', dir: 'out', bits: 8 },
      { name: 'ovf', dir: 'out', bits: 1 },
    ],
    'timer0-pwm': [
      { name: 'clk', dir: 'in', bits: 1 },
      { name: 'reset', dir: 'in', bits: 1 },
      { name: 'duty', dir: 'in', bits: 8 },
      { name: 'count', dir: 'out', bits: 8 },
      { name: 'pwm', dir: 'out', bits: 1 },
    ],
    'spi-byte': [
      { name: 'clk', dir: 'in', bits: 1 },
      { name: 'reset', dir: 'in', bits: 1 },
      { name: 'data', dir: 'in', bits: 8 },
      { name: 'sck', dir: 'out', bits: 1 },
      { name: 'mosi', dir: 'out', bits: 1 },
      { name: 'done', dir: 'out', bits: 1 },
    ],
  };

/** Signals compared, and the first row compared (row 0 is the reset tick for the timers). */
export const COMPARED: Record<LessonKind, { signals: string[]; from: number }> = {
  'timer0-count': { signals: ['count', 'ovf'], from: 1 },
  'timer0-pwm': { signals: ['count', 'pwm'], from: 1 },
  'spi-byte': { signals: ['sck', 'mosi', 'done'], from: 0 },
};

/** Window lengths in lesson ticks: two full counts, three PWM periods, one byte. */
export const WINDOW_TICKS: Record<LessonKind, number> = {
  'timer0-count': 512,
  'timer0-pwm': 768,
  'spi-byte': 16,
};

/** Ports the module is missing or has with the wrong direction or width. */
export function portProblems(kind: LessonKind, ports: Port[]): string[] {
  return LESSON_PORTS[kind].flatMap((want) => {
    const p = ports.find((x) => x.net === want.name);
    const what = `${want.dir === 'in' ? 'an input' : 'an output'} called ${want.name}${want.bits > 1 ? ` [${want.bits - 1}:0]` : ''}`;
    if (!p) return [`The module needs ${what}.`];
    if (p.dir !== want.dir || p.bits !== want.bits) return [`${want.name} should be ${what}.`];
    return [];
  });
}

/** Records the chip's next window for this lesson. */
export function recordChip(kind: LessonKind, uno: Uno): ChipWindow {
  if (kind === 'timer0-count') return recordTimer0Count(uno, WINDOW_TICKS[kind]);
  if (kind === 'timer0-pwm') return recordTimer0Pwm(uno, WINDOW_TICKS[kind]);
  return recordSpiByte(uno);
}

/**
 * Clocks the learner's circuit through the same window: reset (with the chip's inputs) for the
 * first tick, then one clock tick per chip tick. Row k is read after tick k.
 */
export function driveLearner(kind: LessonKind, run: LogicRun, chip: ChipWindow): Row[] {
  const read = (): Row => run.values();
  if (kind === 'timer0-pwm') run.set('duty', chip.duty ?? 0);
  if (kind === 'spi-byte') run.set('data', chip.byte ?? 0);
  run.set('reset', 1);
  run.tick();
  const rows = [read()];
  run.set('reset', 0);
  for (let k = 1; k < chip.rows.length; k++) {
    if (kind === 'timer0-pwm') run.set('duty', chip.rows[k]!.duty ?? 0);
    run.tick();
    rows.push(read());
  }
  return rows;
}

export interface Difference {
  tick: number;
  signal: string;
  chip: number | null;
  yours: number | null;
}

export interface Comparison {
  kind: LessonKind;
  chip: ChipWindow;
  yours: Row[];
  signals: string[];
  from: number;
  /** Every row and signal where the two differ (a null on the chip's side is not compared). */
  differences: Difference[];
  match: boolean;
}

export function compareRows(kind: LessonKind, chip: ChipWindow, yours: Row[]): Comparison {
  const { signals, from } = COMPARED[kind];
  const differences: Difference[] = [];
  for (let k = from; k < chip.rows.length; k++)
    for (const signal of signals) {
      const c = chip.rows[k]![signal] ?? null;
      const y = yours[k]?.[signal] ?? null;
      if (c !== null && c !== y) differences.push({ tick: k, signal, chip: c, yours: y });
    }
  return { kind, chip, yours, signals, from, differences, match: differences.length === 0 };
}

import { HeadlessCircuit } from 'digitaljs';
import { parseHex } from '../../sim/hex';
import { CLOCK_HZ } from '../../sim/constants';
import { Uno } from '../../sim/uno';
import { LogicRun, type DjsCircuitLike, type Port } from '../circuit';
import type { DigitalJsCircuit } from '../synth';
import {
  compareRows,
  driveLearner,
  portProblems,
  recordChip,
  type Comparison,
  type LessonKind,
} from './compare';

/** One simulated chip per lesson, running on between compares so each window is a new one. */
const chips = new Map<string, Promise<Uno>>();

function chipFor(lessonId: string, hexUrl: string) {
  let uno = chips.get(lessonId);
  if (!uno) {
    uno = fetch(hexUrl)
      .then((r) =>
        r.ok ? r.text() : Promise.reject(new Error(`the demo program did not load (${r.status})`)),
      )
      .then((hex) => new Uno(parseHex(hex)));
    chips.set(lessonId, uno);
    uno.catch(() => chips.delete(lessonId));
  }
  return uno;
}

export type CompareOutcome =
  { kind: 'compared'; comparison: Comparison } | { kind: 'ports'; problems: string[] };

/**
 * Records the real block's next window in avr8js and clocks a copy of the learner's circuit
 * (not the one on screen) through the same ticks.
 */
export async function compareLesson(
  lessonId: string,
  kind: LessonKind,
  hexUrl: string,
  circuit: DigitalJsCircuit,
  ports: Port[],
): Promise<CompareOutcome> {
  const problems = portProblems(kind, ports);
  if (problems.length) return { kind: 'ports', problems };
  const uno = await chipFor(lessonId, hexUrl);
  const window = recordChip(kind, uno);
  const run = new LogicRun(new HeadlessCircuit(circuit) as unknown as DjsCircuitLike, ports);
  try {
    const comparison = compareRows(kind, window, driveLearner(kind, run, window));
    // Fade changes its brightness every 30 ms: move on, so the next window has another duty.
    if (kind === 'timer0-pwm') uno.run((CLOCK_HZ / 1000) * 40);
    return { kind: 'compared', comparison };
  } finally {
    run.dispose();
  }
}

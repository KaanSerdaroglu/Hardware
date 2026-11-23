import {
  CircuitLessonSchema,
  type CircuitCheck,
  type CircuitLesson,
} from '../../schemas/circuitLesson';
import type { CircuitProject } from '../../schemas/circuit';
import type { Snapshot } from './electrical/types';
import { compileNets } from './project';
import { terminalKey } from './catalog';

// Bundled at build time and validated by `npm run check:content`.
const files = import.meta.glob('../../../content/circuit/lessons/*.json', {
  import: 'default',
  eager: true,
}) as Record<string, unknown>;

/** Parsed through the schema, so defaults (empty checks, citations) are filled in. */
export const circuitLessons: CircuitLesson[] = Object.values(files)
  .map((raw) => CircuitLessonSchema.parse(raw))
  .sort((a, b) => a.order - b.order);
export const circuitLessonById = new Map(circuitLessons.map((l) => [l.id, l]));
export const circuitLessonHref = (lesson: CircuitLesson, step = 1) =>
  `/circuits?lesson=${lesson.id}&step=${step}`;

export type CheckResult = { pass: boolean; observed: string };
const range = (value: number, c: { min?: number; max?: number }) =>
  (c.min === undefined || value >= c.min) && (c.max === undefined || value <= c.max);
const mA = (a: number) => `${(a * 1000).toFixed(3)} mA`;

/** Evaluates one lesson check against the project and the latest simulation snapshot. */
export function evaluateCheck(
  check: CircuitCheck,
  project: CircuitProject,
  snapshot: Snapshot | null,
): CheckResult {
  const unknown = { pass: false, observed: 'Unknown (no current reading)' };
  const active = snapshot?.events.filter((e) => !e.resolved) ?? [];
  switch (check.kind) {
    case 'current': {
      const a = snapshot?.reading.amps[check.branch];
      if (a == null) return unknown;
      return { pass: range(a, check), observed: mA(a) };
    }
    case 'voltage': {
      const [component, terminal] = check.terminal.split('/');
      const net = compileNets(project).find((n) =>
        n.terminals.some(
          (t) => terminalKey(t) === terminalKey({ component: component!, terminal: terminal! }),
        ),
      );
      const v = net ? snapshot?.reading.volts[net.id] : null;
      if (v == null) return unknown;
      return { pass: range(v, check), observed: `${v.toFixed(3)} V` };
    }
    case 'finding': {
      const found = active.some((e) => e.code === check.code);
      return {
        pass: found === check.active,
        observed: found ? 'This notice is active' : 'This notice is not active',
      };
    }
    case 'no-errors': {
      const errors = active.filter((e) => e.severity === 'error');
      return {
        pass: !!snapshot && errors.length === 0,
        observed: errors.length ? `${errors.length} stopping problem(s)` : 'No stopping problems',
      };
    }
    case 'running':
      return {
        pass: !!snapshot?.running,
        observed: snapshot?.running ? 'Running' : 'Paused or stopped',
      };
    case 'npn': {
      const state = snapshot?.reading.transistors[check.component]?.state ?? 'Unknown';
      return { pass: state === check.state, observed: state };
    }
    case 'transcript': {
      const text = (snapshot?.uart.terminals[check.component]?.transcript ?? [])
        .filter((e) => e.dir === 'rx')
        .map((e) => e.text)
        .join('');
      return {
        pass: text.includes(check.contains),
        observed: text ? `Received ${text.length} characters` : 'Nothing received yet',
      };
    }
    case 'adc': {
      const adc = snapshot?.adc;
      if (!adc) return { pass: false, observed: 'No conversion yet' };
      return { pass: range(adc.value, check), observed: `${adc.value} / 1023` };
    }
    case 'glow': {
      const g = snapshot?.brightness[check.component];
      if (g == null) return unknown;
      return { pass: range(g, check), observed: `${Math.round(g * 100)}% of the 20 mA glow scale` };
    }
    case 'parameter': {
      const c = project.components.find((x) => x.id === check.component);
      const value = (c?.parameters as Record<string, unknown> | undefined)?.[check.name];
      if (typeof value !== 'number') return { pass: false, observed: 'Component not found' };
      return { pass: range(value, check), observed: String(value) };
    }
    case 'pressed': {
      const pressed = !!snapshot?.pressed.includes(check.component);
      return { pass: pressed, observed: pressed ? 'Pressed' : 'Released' };
    }
  }
}

const DONE_KEY = 'hardware-explorer:circuit-lessons-done';
/** Lessons finished in this browser (never part of exported projects). */
export function loadFinished(): Set<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((v) => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
}
export function saveFinished(id: string) {
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify([...new Set([...loadFinished(), id])]));
  } catch {
    // Storage can be refused (private windows); the mark then lasts for this visit only.
  }
}

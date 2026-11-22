import type { LogicLesson } from '../../../schemas';
import type { LessonKind } from './compare';

// Bundled at build time and validated by `npm run check:content`, like the other content.
const metas = import.meta.glob('../../../../content/logic/lessons/*/lesson.json', {
  import: 'default',
  eager: true,
}) as Record<string, LogicLesson>;
const files = import.meta.glob('../../../../content/logic/lessons/*/*.v', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export type Lesson = LogicLesson & { skeleton: string; solution: string };

const fileOf = (id: string, name: string) =>
  Object.entries(files).find(([p]) => p.endsWith(`/lessons/${id}/${name}`))?.[1] ?? '';

export const lessons: Lesson[] = Object.values(metas)
  .map((l) => ({
    ...l,
    skeleton: fileOf(l.id, 'skeleton.v'),
    solution: fileOf(l.id, 'solution.v'),
  }))
  .sort((a, b) => a.order - b.order);

export const lessonById = new Map(lessons.map((l) => [l.id, l]));

/** The editor's key for a lesson's code, kept apart from the starters'. */
export const lessonDocId = (id: string) => `lesson:${id}`;

/**
 * Matching windows a lesson needs: the counter one; PWM two different duty values; the shift
 * register both bytes of "Hi".
 */
export const PASSES_NEEDED: Record<LessonKind, number> = {
  'timer0-count': 1,
  'timer0-pwm': 2,
  'spi-byte': 2,
};

const KEY = (id: string) => `hardware-explorer:lesson:${id}`;

/** The windows that matched (duty values or bytes; 0 for the counter), saved per lesson. */
export function loadPasses(id: string): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY(id)) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

export function savePass(id: string, value: number): number[] {
  const passes = [...new Set([...loadPasses(id), value])];
  try {
    localStorage.setItem(KEY(id), JSON.stringify(passes));
  } catch {
    // Storage may be refused (private windows); progress then lasts until the tab closes.
  }
  return passes;
}

export const isDone = (lesson: LogicLesson, passes = loadPasses(lesson.id)) =>
  passes.length >= PASSES_NEEDED[lesson.kind];

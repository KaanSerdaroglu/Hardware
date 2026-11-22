/**
 * "My sketch": the one sketch of the learner's own that the browser keeps (in localStorage), with
 * the demo it started from. Storage can be missing or full (private windows, blocked site data);
 * the editor then still works, it just isn't kept.
 */

export interface MySketch {
  source: string;
  /** The demo it started from, whose parts stay wired to the board; null for none. */
  basedOn: string | null;
}

const KEY = 'hardware-explorer:my-sketch';

type Listener = () => void;
const listeners = new Set<Listener>();
let cached: MySketch | null | undefined;

function read(): MySketch | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<MySketch>;
    return typeof v.source === 'string'
      ? { source: v.source, basedOn: typeof v.basedOn === 'string' ? v.basedOn : null }
      : null;
  } catch {
    return null;
  }
}

export function loadMySketch(): MySketch | null {
  if (cached === undefined) cached = read();
  return cached;
}

export function saveMySketch(sketch: MySketch) {
  cached = sketch;
  try {
    localStorage.setItem(KEY, JSON.stringify(sketch));
  } catch {
    // Not kept; the sketch stays in the editor for this visit.
  }
  for (const fn of listeners) fn();
}

/** For useSyncExternalStore: the run bar offers "My sketch" once one is kept. */
export function subscribeMySketch(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The starting text of a new sketch with nothing to start from. */
export const EMPTY_SKETCH = `void setup() {
  // Runs once, when the board starts.
}

void loop() {
  // Runs again and again.
}
`;

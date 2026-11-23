/**
 * Unsaved edits in the Code tab, one per program ("demo:blink", "mine"), kept for this visit
 * only. A program has a draft only while its text differs from what is saved, so any draft means
 * unsaved changes: leaving the page then asks first. Saving (compile and run) clears the draft.
 */

type Listener = () => void;
const drafts = new Map<string, string>();
const listeners = new Set<Listener>();
let version = 0;

const notify = () => {
  version++;
  for (const fn of listeners) fn();
};

export const getDraft = (key: string) => drafts.get(key);

/** Keeps `text` as the draft of `key`, or drops the draft when it equals the saved `original`. */
export function setDraft(key: string, text: string, original: string) {
  const had = drafts.get(key);
  if (text === original) {
    if (had === undefined) return;
    drafts.delete(key);
  } else {
    if (had === text) return;
    drafts.set(key, text);
  }
  notify();
}

export function clearDraft(key: string) {
  if (drafts.delete(key)) notify();
}

export const hasDrafts = () => drafts.size > 0;

/** For useSyncExternalStore: changes whenever any draft does. */
export const draftsVersion = () => version;
export function subscribeDrafts(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// Leaving the page (reload, closing the tab, another site) with unsaved changes asks first.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    if (!hasDrafts()) return;
    e.preventDefault();
    e.returnValue = '';
  });
}

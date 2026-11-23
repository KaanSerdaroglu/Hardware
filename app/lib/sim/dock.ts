import type { StripTab } from './session';

/**
 * The code panel under the board (the "dock"): how tall it is, and which tab was open last.
 * Both are remembered in this browser; storage can be refused (private windows), and then the
 * choice lasts for this visit only.
 */
export type DockSize = 'closed' | 'mid' | 'tall';
export const DOCK_SIZES: DockSize[] = ['closed', 'mid', 'tall'];

const SIZE_KEY = 'hardware-explorer:dock-size';
const TAB_KEY = 'hardware-explorer:dock-tab';
const TABS: StripTab[] = ['code', 'serial', 'events', 'analyser'];

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered; see above.
  }
};

// A first visit starts at medium height on a wide screen, hidden on a narrow one.
const narrow = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(max-width: 1100px)').matches;
let size: DockSize = (DOCK_SIZES as string[]).includes(read(SIZE_KEY) ?? '')
  ? (read(SIZE_KEY) as DockSize)
  : narrow()
    ? 'closed'
    : 'mid';
// The height the panel had when it was last open, for the Code button to bring back.
let lastOpen: DockSize = size === 'closed' ? 'mid' : size;
const listeners = new Set<() => void>();

export const getDockSize = () => size;
export const subscribeDock = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
/** `remember: false` changes the size for now only (a tour opening the panel, for example). */
export const setDockSize = (next: DockSize, remember = true) => {
  if (remember) write(SIZE_KEY, next);
  if (next !== 'closed') lastOpen = next;
  if (next === size) return;
  size = next;
  listeners.forEach((fn) => fn());
};
export const toggleDock = () => setDockSize(size === 'closed' ? lastOpen : 'closed');
/** Opens the panel at the height it had last. */
export const openDock = () => {
  if (size === 'closed') setDockSize(lastOpen);
};

/** The tab the learner had open last; Code on a first visit. */
export const loadDockTab = (): StripTab => {
  const saved = read(TAB_KEY);
  return (TABS as string[]).includes(saved ?? '') ? (saved as StripTab) : 'code';
};
export const saveDockTab = (tab: StripTab) => write(TAB_KEY, tab);

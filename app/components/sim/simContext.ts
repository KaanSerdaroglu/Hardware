import { createContext, useContext, useSyncExternalStore } from 'react';
import type { SimSession } from '../../lib/sim/session';

export const SimContext = createContext<SimSession | null>(null);

export function useSim(): SimSession {
  const session = useContext(SimContext);
  if (!session) throw new Error('useSim needs a SimProvider');
  return session;
}

/** Re-renders when the status changes: what is loaded, running, time, serial text. */
export function useSimStatus() {
  const session = useSim();
  return useSyncExternalStore(session.subscribe, session.getStatus);
}

/** Re-renders on every frame with the pins by chip pin name ("PB5"). */
export function useSimPins() {
  const session = useSim();
  return useSyncExternalStore(
    (fn) => session.onFrame(fn),
    () => session.pins,
  );
}

/** Re-renders on every frame; returns the session's tracer (null in sessions without one). */
export function useSimTrace() {
  const session = useSim();
  useSyncExternalStore(
    (fn) => session.onFrame(fn),
    () => session.trace?.version ?? 0,
  );
  return session.trace;
}

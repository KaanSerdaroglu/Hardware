import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { getChip } from '../../lib/chips';
import { SimSession } from '../../lib/sim/session';
import { Trace } from '../../lib/sim/trace';
import { SimContext } from './simContext';

const createWorker = () =>
  new Worker(new URL('../../lib/sim/worker.ts', import.meta.url), { type: 'module' });

/**
 * One simulated Uno for the whole app, so the board and chip pages show the same running chip.
 * It pauses when the learner leaves the microcontroller lab and resumes on return.
 */
export function SimProvider({
  children,
  session: given,
}: {
  children: ReactNode;
  /** For tests: a session with a fake worker. */
  session?: SimSession;
}) {
  const [session] = useState(
    () => given ?? new SimSession(createWorker, new Trace(getChip('atmega328p')!)),
  );
  const { pathname } = useLocation();
  const inLab = pathname.startsWith('/mcu');
  useEffect(() => {
    if (inLab) session.enterLab();
    else session.leaveLab();
  }, [inLab, session]);
  // For the browser tests: read what the simulated chip is doing.
  useEffect(() => {
    const w = window as unknown as { __hardwareExplorerSim?: unknown };
    w.__hardwareExplorerSim = {
      pin: (name: string) => session.pins.get(name),
      leds: () => session.frame?.leds,
    };
    return () => {
      delete w.__hardwareExplorerSim;
    };
  }, [session]);
  return <SimContext.Provider value={session}>{children}</SimContext.Provider>;
}

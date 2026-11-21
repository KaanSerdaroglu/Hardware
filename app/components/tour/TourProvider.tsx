import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { SimSession, SimStatus } from '../../lib/sim/session';
import { analogChannel, chipPinOf } from '../../lib/sim/unoPins';
import { sketchById } from '../../lib/sketches';
import { saveWelcomed, tourById } from '../../lib/tours';
import type { TourAction, TourStep } from '../../schemas';
import { useSim } from '../sim/simContext';
import { TourContext, type TourState } from './tourContext';

/** Waits until the session's status satisfies `done`, or the step is left (`signal`). */
function until(sim: SimSession, done: (s: SimStatus) => boolean, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (done(sim.getStatus()) || signal.aborted) return resolve();
    const stop = sim.subscribe(() => {
      if (done(sim.getStatus()) || signal.aborted) {
        stop();
        resolve();
      }
    });
    signal.addEventListener('abort', () => {
      stop();
      resolve();
    });
  });
}

/** Asks the 3D board to change its camera ("angled" or "top"), once it is on screen. */
export const BOARD_VIEW_EVENT = 'hardware-explorer:board-view';

/**
 * Runs guided tours. The tour and step live in the URL (?tour=blink&step=3) next to the
 * selection, so tours work on the board and chip pages alike, can be linked to, and survive a
 * reload. Opening a step applies its actions in order; a waiting step unlocks Next when the
 * learner has done what it asks.
 */
export function TourProvider({ children }: { children: ReactNode }) {
  const sim = useSim();
  const navigate = useNavigate();
  const location = useLocation();
  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const tour = tourById.get(params.get('tour') ?? '');
  const stepNumber = Math.max(
    1,
    Math.min(Number(params.get('step')) || 1, tour?.steps.length ?? 1),
  );
  const step = tour?.steps[stepNumber - 1];
  const [busy, setBusy] = useState<string | null>(null);
  // The step (by key) whose wait the learner has completed.
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const [applied, setApplied] = useState(0);
  const abort = useRef<AbortController | null>(null);
  // The latest location, for actions that finish after the URL has moved on.
  const here = useRef(location);
  useEffect(() => {
    here.current = location;
  }, [location]);
  const currentQuery = () => new URLSearchParams(here.current.search);
  const currentPath = () => here.current.pathname || '/mcu';

  /** A lab URL that keeps the tour, step and demo. */
  const urlFor = useCallback(
    (path: string, selection: Record<string, string>, n = stepNumber) => {
      const q = new URLSearchParams(selection);
      if (tour) {
        q.set('tour', tour.id);
        q.set('step', String(n));
        if (tour.sketch && sim.getStatus().source?.kind === 'demo') q.set('sketch', tour.sketch);
      }
      return `${path}?${q.toString()}`;
    },
    [tour, stepNumber, sim],
  );

  const apply = useCallback(
    async (s: TourStep, signal: AbortSignal) => {
      if (!tour) return;
      for (const a of s.actions as TourAction[]) {
        if (signal.aborted) return;
        switch (a.type) {
          case 'board': {
            const sel: Record<string, string> = a.pin
              ? { pin: a.pin }
              : a.part
                ? { part: a.part }
                : {};
            void navigate(urlFor('/mcu', sel), { replace: true });
            if (a.view) {
              // Let the board appear first, then turn the camera.
              setTimeout(
                () => window.dispatchEvent(new CustomEvent(BOARD_VIEW_EVENT, { detail: a.view })),
                300,
              );
            }
            break;
          }
          case 'chip': {
            const sel: Record<string, string> = {};
            if (a.register) sel.register = a.register;
            else if (a.block) sel.block = a.block;
            else if (a.pin) sel.pin = String(a.pin);
            if (a.view === 'pinout') sel.view = 'pinout';
            void navigate(urlFor('/mcu/chip/atmega328p', sel), { replace: true });
            break;
          }
          case 'load': {
            const sketch = tour.sketch ? sketchById.get(tour.sketch) : undefined;
            if (!sketch?.hexUrl) break;
            const current = sim.getStatus().source;
            if (!a.fresh && current?.kind === 'demo' && current.id === sketch.id) break;
            setBusy('Loading the sketch…');
            const watched = sketch.watch.flatMap((l) =>
              chipPinOf.get(l) ? [chipPinOf.get(l)!] : [],
            );
            const analog = sketch.parts.flatMap((p) => {
              const ch = p.type === 'potentiometer' ? analogChannel(p.pin) : undefined;
              return ch === undefined ? [] : [[ch, 2.5] as [number, number]];
            });
            await sim.loadDemo(sketch.id, sketch.hexUrl, watched, analog, sketch.lines, false);
            // Now the demo is loaded, the URL can name it without the run bar starting it again.
            const q = currentQuery();
            q.set('sketch', sketch.id);
            void navigate(`${currentPath()}?${q.toString()}`, {
              replace: true,
            });
            break;
          }
          case 'run-to-line':
            setBusy(`Running to line ${a.line}…`);
            sim.runToLine(a.line);
            await until(sim, (st) => st.pausedOn?.event === `line:${a.line}`, signal);
            break;
          case 'run-until':
            setBusy(`Running until ${a.event}…`);
            sim.setPauseOn(a.event);
            sim.run();
            await until(sim, (st) => st.pausedOn?.event === a.event, signal);
            break;
          case 'run-for': {
            setBusy(`Running for ${a.ms} ms…`);
            const end = sim.getStatus().timeMs + a.ms;
            sim.run();
            await until(sim, (st) => st.timeMs >= end, signal);
            sim.pause();
            break;
          }
          case 'run':
            sim.run();
            break;
          case 'pause':
            sim.pause();
            break;
          case 'tab':
            sim.setStripTab(a.tab);
            if (a.watch)
              sim.setWatched(a.watch.flatMap((l) => (chipPinOf.get(l) ? [chipPinOf.get(l)!] : [])));
            break;
        }
      }
    },
    [tour, sim, navigate, urlFor],
  );

  // Open a step: cancel whatever the last one was doing, then apply this one's actions.
  const key = tour && step ? `${tour.id}:${step.id}:${applied}` : null;
  useEffect(() => {
    if (!tour || !step) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    // Start after this render: the actions set state (busy, navigation) as they go.
    void Promise.resolve()
      .then(() => apply(step, controller.signal))
      .finally(() => {
        if (!controller.signal.aborted) setBusy(null);
      });
    return () => controller.abort();
    // Only a new step (or "Back to this step") re-applies; navigation within a step does not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // A waiting step watches for the learner's action.
  useEffect(() => {
    if (!step?.wait) return;
    const wait = step.wait;
    const pin = wait.pin ? chipPinOf.get(wait.pin) : undefined;
    const channel = wait.pin ? analogChannel(wait.pin) : undefined;
    const startVolts = channel === undefined ? 0 : (sim.analog.get(channel) ?? 0);
    const startSent = sim.getStatus().serialSent;
    const check = () => {
      if (wait.kind === 'press' && pin && sim.pins.get(pin)?.high === false) setDoneKey(key);
      if (wait.kind === 'turn' && channel !== undefined)
        if (Math.abs((sim.analog.get(channel) ?? 0) - startVolts) > 0.3) setDoneKey(key);
      if (wait.kind === 'send' && sim.getStatus().serialSent > startSent) setDoneKey(key);
    };
    const offFrame = sim.onFrame(check);
    const offStatus = sim.subscribe(check);
    return () => {
      offFrame();
      offStatus();
    };
  }, [step, sim, key]);

  const go = useCallback(
    (n: number) => {
      if (!tour) return;
      saveWelcomed();
      const q = currentQuery();
      q.set('tour', tour.id);
      q.set('step', String(n));
      void navigate(`${currentPath()}?${q.toString()}`);
    },
    [tour, navigate],
  );

  const value = useMemo<TourState | null>(
    () =>
      tour && step
        ? {
            tour,
            step,
            stepNumber,
            busy,
            waitDone: !step.wait || doneKey === key,
            next: () => go(stepNumber + 1),
            back: () => go(stepNumber - 1),
            reapply: () => setApplied((n) => n + 1),
            exit: () => {
              abort.current?.abort();
              setBusy(null);
              const q = currentQuery();
              q.delete('tour');
              q.delete('step');
              void navigate(q.toString() ? `${currentPath()}?${q.toString()}` : currentPath());
            },
          }
        : null,
    [tour, step, stepNumber, busy, doneKey, key, go, navigate],
  );

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}

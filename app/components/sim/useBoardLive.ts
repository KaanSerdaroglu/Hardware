import { useMemo } from 'react';
import type { LivePin, LiveSource } from '../board/three/live-context';
import { useLab } from '../../lib/lab';
import { useSim, useSimStatus } from './simContext';

/**
 * The running simulation in the 3D board's terms: header pins ("IOH.6") instead of chip pins
 * ("PB5"), and the on-board LEDs. Null while nothing is loaded.
 */
export function useBoardLive(): LiveSource | null {
  const sim = useSim();
  const { headerPinsOf } = useLab();
  const { source } = useSimStatus();
  const live = useMemo<LiveSource>(() => {
    const state = { byHeader: new Map<string, LivePin>() };
    const rebuild = () => {
      const next = new Map<string, LivePin>();
      for (const [name, pin] of sim.pins)
        for (const id of headerPinsOf.get(name) ?? []) next.set(id, pin);
      state.byHeader = next;
    };
    return {
      subscribe: (fn) =>
        sim.onFrame(() => {
          rebuild();
          fn();
        }),
      pin: (id) => state.byHeader.get(id),
      leds: () => sim.frame?.leds ?? null,
    };
  }, [sim, headerPinsOf]);
  return source ? live : null;
}

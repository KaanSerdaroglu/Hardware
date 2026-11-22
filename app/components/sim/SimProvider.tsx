import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { getChip } from '../../lib/chips';
import { labFor } from '../../lib/lab';
import { FLASH_BASE, FLASH_BYTES } from '../../lib/pico/pico';
import { RP2040_PROFILE } from '../../lib/pico/trace-profile';
import { picoManifest } from '../../lib/pico/sketches';
import { SimSession } from '../../lib/sim/session';
import { Trace } from '../../lib/sim/trace';
import { SimContext } from './simContext';

const createWorker = () =>
  new Worker(new URL('../../lib/sim/worker.ts', import.meta.url), { type: 'module' });
const createPicoWorker = () =>
  new Worker(new URL('../../lib/pico/worker.ts', import.meta.url), { type: 'module' });

/** The Pico's boot ROM, built by npm run build:pico-sketches (see docs/simulation-differences.md). */
async function picoRom() {
  const url = `${import.meta.env.BASE_URL}${picoManifest?.bootrom.file ?? 'sketches/pico/bootrom.bin'}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`could not load the Pico's boot ROM (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

/** The Pico's session, made the first time the Pico's lab opens and kept for the visit. */
let picoShared: SimSession | null = null;
function picoSession() {
  return (picoShared ??= new SimSession(
    createPicoWorker,
    new Trace(getChip('rp2040')!, RP2040_PROFILE),
    {
      id: 'pico',
      flashBytes: FLASH_BYTES,
      flashBase: FLASH_BASE,
      rom: picoRom,
    },
  ));
}

/**
 * One simulated board per lab for the whole app, so the board and chip pages show the same
 * running chip: the Uno under /mcu, the Pico under /pico (made the first time it is needed).
 * Each pauses when the learner leaves its lab and resumes on return.
 */
export function SimProvider({
  children,
  session: given,
}: {
  children: ReactNode;
  /** For tests: a session with a fake worker. */
  session?: SimSession;
}) {
  const [uno] = useState(
    () => given ?? new SimSession(createWorker, new Trace(getChip('atmega328p')!)),
  );
  const { pathname } = useLocation();
  const lab = labFor(pathname).id;
  const inLab = pathname.startsWith('/mcu') || pathname.startsWith('/pico');
  const session = lab === 'pico' && !given ? picoSession() : uno;
  const pico = lab === 'pico' || picoShared ? picoShared : null;
  useEffect(() => {
    for (const [id, s] of [
      ['uno', uno],
      ['pico', pico],
    ] as const) {
      if (!s) continue;
      if (inLab && lab === id) s.enterLab();
      else s.leaveLab();
    }
  }, [inLab, lab, uno, pico]);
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

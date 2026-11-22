/// <reference lib="webworker" />
// The simulated Raspberry Pi Pico runs here, off the page's main thread, like the Uno.
import { Engine } from '../sim/engine';
import type { ToWorker } from '../sim/protocol';
import { Pico, PICO_CLOCK_HZ } from './pico';

declare const self: DedicatedWorkerGlobalScope;

const engine = new Engine(
  (message) => self.postMessage(message),
  undefined,
  undefined,
  (flash, { registers, rom }) => {
    if (!rom) throw new Error('the Pico needs its boot ROM');
    return new Pico(flash, rom, { registers });
  },
  PICO_CLOCK_HZ,
);
self.onmessage = (e: MessageEvent<ToWorker>) => engine.handle(e.data);

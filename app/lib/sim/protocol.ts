import type { TracedRegister, UnoFrame } from './uno';

/** Simulation speed: a multiple of real time, or as fast as the computer can go. */
export type Speed = 1 | 0.1 | 0.01 | 'max';

/** Messages from the page to the simulator worker. */
export type ToWorker =
  | { type: 'load'; flash: Uint8Array; registers?: TracedRegister[] }
  | { type: 'run' }
  | { type: 'pause' }
  | { type: 'reset' }
  | { type: 'step'; unit: 'instruction' | 'ms' }
  | { type: 'speed'; speed: Speed }
  | { type: 'serial'; text: string }
  | { type: 'analog'; channel: number; volts: number }
  | { type: 'input'; pin: string; level: boolean | undefined }
  /** Stop at the next of these events (vector names, e.g. "TIMER0_OVF"); [] disarms. */
  | { type: 'pauseOn'; events: string[] };

/** Messages from the simulator worker to the page. */
export type FromWorker =
  { type: 'frame'; frame: UnoFrame; running: boolean } | { type: 'error'; message: string };

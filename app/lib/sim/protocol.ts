import type { TracedRegister, UnoFrame } from './constants';

/** Simulation speed: a multiple of real time, or as fast as the computer can go. */
export type Speed = 1 | 0.1 | 0.01 | 'max';

/** Messages from the page to the simulator worker. */
export type ToWorker =
  /** A program to run; `rom` is the board's boot ROM, when it has one (the Pico). */
  | { type: 'load'; flash: Uint8Array; registers?: TracedRegister[]; rom?: Uint8Array }
  | { type: 'run' }
  | { type: 'pause' }
  | { type: 'reset' }
  | { type: 'step'; unit: 'instruction' | 'ms' }
  | { type: 'speed'; speed: Speed }
  | { type: 'serial'; text: string }
  | { type: 'analog'; channel: number; volts: number }
  | { type: 'input'; pin: string; level: boolean | undefined }
  /** Stop at the next of these events (vector names, e.g. "TIMER0_OVF"); [] disarms. */
  | { type: 'pauseOn'; events: string[] }
  /** The demo's line table, [byte address, line]; [] for programs without one. */
  | { type: 'lines'; rows: [number, number][] }
  /** Run until the sketch reaches its next line. */
  | { type: 'stepLine' }
  /** Run until the sketch next reaches this line. */
  | { type: 'runToLine'; line: number }
  | { type: 'breakpoints'; lines: number[] };

/** Messages from the simulator worker to the page. */
export type FromWorker =
  { type: 'frame'; frame: UnoFrame; running: boolean } | { type: 'error'; message: string };

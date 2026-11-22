import type { SynthResult } from './synth';

export type YosysRequest =
  | { type: 'prepare' }
  | { type: 'build'; id: number; source: string }
  /** Synthesis for the iCE40's logic cells (synth_ice40), for the FPGA view. */
  | { type: 'ice40'; id: number; source: string; top: string };

export type YosysResponse =
  | { type: 'progress'; done: number; total: number }
  | { type: 'ready' }
  | { type: 'failed'; message: string }
  | { type: 'built'; id: number; result: SynthResult }
  | { type: 'ice40'; id: number; json: string | null; log: string };

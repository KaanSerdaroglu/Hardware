import type { SynthResult } from './synth';

export type YosysRequest = { type: 'prepare' } | { type: 'build'; id: number; source: string };

export type YosysResponse =
  | { type: 'progress'; done: number; total: number }
  | { type: 'ready' }
  | { type: 'failed'; message: string }
  | { type: 'built'; id: number; result: SynthResult };

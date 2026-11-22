import type { FpgaPlacement } from './flow';

export type FpgaRequest = { type: 'place'; id: number; json: string };

export type FpgaResponse =
  | { type: 'progress'; done: number; total: number }
  | { type: 'placed'; id: number; placement: FpgaPlacement | null; log: string };

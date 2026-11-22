import type { CompileResult } from './toolchain';

/** Messages from the page to the compiler worker. */
export type ToCompiler = { type: 'load' } | { type: 'compile'; id: number; source: string };

/** Messages from the compiler worker to the page. */
export type FromCompiler =
  /** Bytes of the compiler downloaded so far, of `total`. */
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready'; ms: number }
  | { type: 'result'; id: number; result: CompileResult; ms: number }
  | { type: 'error'; message: string };

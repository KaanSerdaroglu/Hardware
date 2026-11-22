import type { FromCompiler, ToCompiler } from './protocol';
import type { CompileResult } from './toolchain';

export type CompilerPhase = 'idle' | 'loading' | 'ready' | 'compiling';

export interface CompilerStatus {
  phase: CompilerPhase;
  /** Download progress while the compiler loads. */
  loaded: number;
  total: number;
  /** Why the compiler could not load or run, until the next attempt. */
  error: string | null;
}

type Listener = () => void;

/**
 * The page's side of the compiler worker. The worker, and the compiler's download (about 20 MB),
 * start with the first compile.
 */
export class CompilerClient {
  private worker: Worker | null = null;
  private status: CompilerStatus = { phase: 'idle', loaded: 0, total: 0, error: null };
  private listeners = new Set<Listener>();
  private pending = new Map<
    number,
    { resolve: (r: CompileResult) => void; reject: (e: Error) => void }
  >();
  private nextId = 1;
  /** How long the last compile took in the worker, in milliseconds. */
  lastMs = 0;

  constructor(private readonly createWorker: () => Worker) {}

  getStatus = () => this.status;
  subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  private set(patch: Partial<CompilerStatus>) {
    this.status = { ...this.status, ...patch };
    for (const fn of this.listeners) fn();
  }

  private send(message: ToCompiler) {
    if (!this.worker) {
      this.worker = this.createWorker();
      this.worker.onmessage = (e: MessageEvent<FromCompiler>) => this.receive(e.data);
    }
    this.worker.postMessage(message);
  }

  private receive(m: FromCompiler) {
    if (m.type === 'progress') this.set({ loaded: m.loaded, total: m.total });
    else if (m.type === 'ready') this.set({ phase: this.pending.size ? 'compiling' : 'ready' });
    else if (m.type === 'result') {
      this.lastMs = m.ms;
      this.pending.get(m.id)?.resolve(m.result);
      this.pending.delete(m.id);
      this.set({ phase: this.pending.size ? 'compiling' : 'ready' });
    } else {
      for (const p of this.pending.values()) p.reject(new Error(m.message));
      this.pending.clear();
      this.set({ phase: 'idle', error: m.message });
    }
  }

  compile(source: string): Promise<CompileResult> {
    const id = this.nextId++;
    const loading = this.status.phase === 'idle';
    this.set({ phase: loading ? 'loading' : 'compiling', error: null });
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.send({ type: 'compile', id, source });
    });
  }
}

let shared: CompilerClient | null = null;
/** The page's one compiler. */
export function compiler(): CompilerClient {
  shared ??= new CompilerClient(
    () => new Worker(new URL('./compiler.worker.ts', import.meta.url), { type: 'module' }),
  );
  return shared;
}

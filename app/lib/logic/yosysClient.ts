import type { SynthResult } from './synth';
import type { YosysRequest, YosysResponse } from './yosysProtocol';

export type YosysState =
  | { kind: 'loading'; done: number; total: number }
  | { kind: 'ready' }
  | { kind: 'failed'; message: string };

/**
 * The synthesiser, in a worker so the page never freezes while it loads (about 16 MB the first
 * time; the browser keeps it afterwards) or while it builds.
 */
export class YosysClient {
  state: YosysState = { kind: 'loading', done: 0, total: 0 };
  private worker: Worker;
  private next = 1;
  private pending = new Map<number, (r: SynthResult) => void>();
  private listeners = new Set<() => void>();

  constructor() {
    this.worker = new Worker(new URL('./yosys.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<YosysResponse>) => {
      const m = e.data;
      if (m.type === 'progress') this.set({ kind: 'loading', done: m.done, total: m.total });
      else if (m.type === 'ready') this.set({ kind: 'ready' });
      else if (m.type === 'failed') this.set({ kind: 'failed', message: m.message });
      else if (m.type === 'built') {
        this.pending.get(m.id)?.(m.result);
        this.pending.delete(m.id);
      }
    };
    this.send({ type: 'prepare' });
  }

  build(source: string): Promise<SynthResult> {
    const id = this.next++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.send({ type: 'build', id, source });
    });
  }

  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  };

  getState = () => this.state;

  dispose() {
    this.worker.terminate();
    this.listeners.clear();
  }

  private set(s: YosysState) {
    this.state = s;
    this.listeners.forEach((f) => f());
  }

  private send(m: YosysRequest) {
    this.worker.postMessage(m);
  }
}

import type { FpgaPlacement } from './flow';
import type { FpgaRequest, FpgaResponse } from './protocol';

export type FpgaState =
  { kind: 'idle' } | { kind: 'loading'; done: number; total: number } | { kind: 'ready' };

/**
 * nextpnr, in its own worker. The worker, and nextpnr with the HX1K's chip database (about 12 MB
 * compressed), load the first time a design is placed.
 */
export class FpgaClient {
  state: FpgaState = { kind: 'idle' };
  private worker: Worker | null = null;
  private next = 1;
  private pending = new Map<
    number,
    (r: { placement: FpgaPlacement | null; log: string }) => void
  >();
  private listeners = new Set<() => void>();

  place(json: string): Promise<{ placement: FpgaPlacement | null; log: string }> {
    if (!this.worker) {
      this.worker = new Worker(new URL('./fpga.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<FpgaResponse>) => {
        const m = e.data;
        if (m.type === 'progress')
          this.set(
            m.done < m.total
              ? { kind: 'loading', done: m.done, total: m.total }
              : { kind: 'ready' },
          );
        else {
          this.set({ kind: 'ready' });
          this.pending.get(m.id)?.({ placement: m.placement, log: m.log });
          this.pending.delete(m.id);
        }
      };
    }
    const id = this.next++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.send({ type: 'place', id, json });
    });
  }

  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  };

  getState = () => this.state;

  private set(s: FpgaState) {
    this.state = s;
    this.listeners.forEach((f) => f());
  }

  private send(m: FpgaRequest) {
    this.worker!.postMessage(m);
  }
}

let shared: FpgaClient | null = null;
/** The page's one nextpnr. */
export const fpgaClient = () => (shared ??= new FpgaClient());

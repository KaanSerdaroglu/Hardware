import { prepareCircuit, type Port } from './circuit';
import { diagnose, type Diagnostic } from './diagnose';
import type { DigitalJsCircuit } from './synth';
import type { YosysClient } from './yosysClient';

export type Build =
  | { kind: 'none' }
  | { kind: 'building'; source: string }
  | {
      kind: 'done';
      source: string;
      ms: number;
      diagnostics: Diagnostic[];
      /** Absent when the build failed. */
      circuit?: { json: DigitalJsCircuit; ports: Port[] };
      /** The top module, when the build succeeded (for the FPGA view). */
      top?: string;
    };

const NONE: Build = { kind: 'none' };

/**
 * The latest build of each module, kept outside React so the page only reads it. A newer build
 * of the same module makes an older one's result irrelevant.
 */
export class LogicBuilds {
  private builds = new Map<string, Build>();
  private seq = new Map<string, number>();
  private listeners = new Set<() => void>();
  private failed = new Set<(id: string) => void>();

  constructor(private readonly yosys: YosysClient) {}

  get(id: string): Build {
    return this.builds.get(id) ?? NONE;
  }

  /** Builds `source` as module `id` (unless that exact text is already built or building). */
  async build(id: string, source: string, force = true) {
    const b = this.get(id);
    if (!force && b.kind !== 'none' && b.source === source) return;
    const n = (this.seq.get(id) ?? 0) + 1;
    this.seq.set(id, n);
    this.set(id, { kind: 'building', source });
    const r = await this.yosys.build(source);
    if (this.seq.get(id) !== n) return;
    const diagnostics = diagnose(source, r.log, r.ok ? { top: r.top } : { reason: r.reason });
    if (r.ok) {
      const { circuit, ports } = prepareCircuit(r.circuit);
      this.set(id, {
        kind: 'done',
        source,
        ms: r.ms,
        diagnostics,
        circuit: { json: circuit, ports },
        top: r.top,
      });
    } else {
      this.set(id, { kind: 'done', source, ms: r.ms, diagnostics });
      this.failed.forEach((f) => f(id));
    }
  }

  /** Calls `f` with a module's id when its build fails, so the page can open the messages. */
  whenFailed(f: (id: string) => void) {
    this.failed.add(f);
    return () => {
      this.failed.delete(f);
    };
  }

  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  };

  private set(id: string, b: Build) {
    this.builds = new Map(this.builds).set(id, b);
    this.listeners.forEach((f) => f());
  }

  /** A value that changes whenever any build does, for useSyncExternalStore. */
  snapshot = () => this.builds;
}

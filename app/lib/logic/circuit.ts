import { Vector3vl } from '3vl';
import type { DigitalJsCircuit } from './synth';

/** A module port as the lab shows it: switches and number boxes in, lamps and numbers out. */
export interface Port {
  /** DigitalJS device id. */
  id: string;
  /** The port's name in the Verilog source. */
  net: string;
  bits: number;
  dir: 'in' | 'out';
  /** A 1-bit input named clk or clock, driven by the lab's clock. */
  clock: boolean;
}

/** A port's value; null while any bit is unknown (x). */
export type Value = number | null;

export interface Sample {
  /**
   * Position on the time axis. With a clock: half clock periods since the build (rising edges are
   * odd). Without one: one step per input change.
   */
  half: number;
  values: Record<string, Value>;
}

/** 64 ticks of history: two samples (high and low) per clock period. */
export const HISTORY_SAMPLES = 128;

const CLOCK_NAMES = new Set(['clk', 'clock']);

type Device = DigitalJsCircuit['devices'][string] & { net?: string; bits?: number; label?: string };

/**
 * Finds the module's ports and swaps DigitalJS's plain inputs and outputs for clickable ones:
 * a 1-bit input becomes a button, a wider one a number box; outputs become lamps and numbers.
 */
export function prepareCircuit(json: DigitalJsCircuit): {
  circuit: DigitalJsCircuit;
  ports: Port[];
} {
  const circuit = structuredClone(json);
  const ports: Port[] = [];
  for (const [id, d] of Object.entries(circuit.devices) as [string, Device][]) {
    // Yosys names the cells it makes itself like "$add$top.v:9$2": noise in a diagram.
    if (d.label?.startsWith('$')) delete d.label;
    if (d.type !== 'Input' && d.type !== 'Output') continue;
    const net = d.net ?? id;
    const bits = d.bits ?? 1;
    const dir = d.type === 'Input' ? 'in' : 'out';
    ports.push({ id, net, bits, dir, clock: dir === 'in' && bits === 1 && CLOCK_NAMES.has(net) });
    d.label = net;
    if (dir === 'in')
      Object.assign(d, bits === 1 ? { type: 'Button' } : { type: 'NumEntry', numbase: 'dec' });
    else Object.assign(d, bits === 1 ? { type: 'Lamp' } : { type: 'NumDisplay', numbase: 'dec' });
  }
  // Inputs first, the clock leading; then outputs, in source order.
  ports.sort(
    (a, b) => Number(b.dir === 'in') - Number(a.dir === 'in') || Number(b.clock) - Number(a.clock),
  );
  return { circuit, ports };
}

/** The part of DigitalJS's HeadlessCircuit (and the browser Circuit) the lab uses. */
export interface DjsCircuitLike {
  readonly hasPendingEvents: boolean;
  updateGatesNext(): unknown;
  setInput(id: string, sig: Vector3vl): void;
  getOutput(id: string): Vector3vl;
  getInputCells(): {
    id: string | number;
    get(k: 'outputSignals'): { out: Vector3vl };
    on(e: string, f: () => void): void;
    off(e: string, f: () => void): void;
  }[];
}

const valueOf = (v: Vector3vl): Value => (v.isFullyDefined ? v.toNumber() : null);

/** Gate updates allowed per settle; a circuit still changing after this has a feedback loop. */
const SETTLE_LIMIT = 20_000;

/**
 * One built circuit, run by the lab: inputs, a clock, and the sample history the waveforms draw.
 * Every change is settled at once, so what is shown and recorded is always the final value.
 */
export class LogicRun {
  readonly ports: Port[];
  readonly samples: Sample[] = [];
  /** True if the circuit never settled (a combinational loop that oscillates). */
  unstable = false;
  private half = 0;
  private listeners = new Set<() => void>();
  private detach: (() => void)[] = [];
  private settling = false;

  constructor(
    private readonly circuit: DjsCircuitLike,
    ports: Port[],
  ) {
    this.ports = ports;
    // Start every input at 0, so nothing begins unknown.
    for (const p of ports) if (p.dir === 'in') circuit.setInput(p.id, Vector3vl.zeros(p.bits));
    this.settle();
    this.record(true);
    // Inputs clicked in the diagram itself: settle, record, tell the page.
    for (const cell of circuit.getInputCells()) {
      const f = () => {
        if (this.settling) return;
        queueMicrotask(() => this.changed());
      };
      cell.on('change:outputSignals', f);
      this.detach.push(() => cell.off('change:outputSignals', f));
    }
  }

  dispose() {
    this.detach.forEach((f) => f());
    this.listeners.clear();
  }

  subscribe(f: () => void) {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  }

  /** Current value of every port. */
  values(): Record<string, Value> {
    const out: Record<string, Value> = {};
    const inputs = new Map(this.circuit.getInputCells().map((c) => [String(c.id), c]));
    for (const p of this.ports) {
      const v =
        p.dir === 'in' ? inputs.get(p.id)?.get('outputSignals').out : this.circuit.getOutput(p.id);
      out[p.net] = v ? valueOf(v) : null;
    }
    return out;
  }

  /** Sets an input (by its Verilog name) and settles the circuit. */
  set(net: string, value: number) {
    const p = this.ports.find((x) => x.net === net && x.dir === 'in');
    if (!p) throw new Error(`no input "${net}"`);
    const max = 2 ** p.bits - 1;
    this.settling = true;
    this.circuit.setInput(
      p.id,
      Vector3vl.fromNumber(Math.max(0, Math.min(max, Math.round(value))), p.bits),
    );
    this.settling = false;
    this.changed();
  }

  get clock(): Port | undefined {
    return this.ports.find((p) => p.clock);
  }

  /** One clock period: rising edge, then falling edge, each settled and recorded. */
  tick() {
    const clk = this.clock;
    if (!clk) return;
    for (const level of [1, 0]) {
      this.settling = true;
      this.circuit.setInput(clk.id, Vector3vl.fromNumber(level, 1));
      this.settling = false;
      this.half++;
      this.settle();
      this.record(true);
    }
    this.emit();
  }

  private changed() {
    this.settle();
    // Without a clock every change is a step of its own; with one, it shows within the half period.
    if (!this.clock) this.half++;
    this.record(!this.clock);
    this.emit();
  }

  private settle() {
    let n = 0;
    while (this.circuit.hasPendingEvents && n++ < SETTLE_LIMIT) this.circuit.updateGatesNext();
    this.unstable = this.circuit.hasPendingEvents;
  }

  /** Appends a sample, or (between clock edges) updates the current one. */
  private record(step: boolean) {
    const values = this.values();
    const last = this.samples.at(-1);
    if (!step && last && last.half === this.half) last.values = values;
    else this.samples.push({ half: this.half, values });
    if (this.samples.length > HISTORY_SAMPLES)
      this.samples.splice(0, this.samples.length - HISTORY_SAMPLES);
  }

  private emit() {
    this.listeners.forEach((f) => f());
  }
}

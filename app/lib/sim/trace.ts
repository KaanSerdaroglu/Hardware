import type { Chip, ChipRegister } from '../chips';
import { CLOCK_HZ, type PinEdges, type TracedRegister, type UnoFrame } from './constants';
import { vectorByName } from './vectors';

export type BlockState = 'off' | 'on' | 'active';

/** One line of the "recent changes" list; repeats of the same thing are folded into it. */
export type ChangeEntry = {
  /** Register id ("ocr0a") or "pin:PD6". */
  key: string;
  /** What to show, e.g. "OCR0A" or "PD6". */
  label: string;
  from: string;
  to: string;
  count: number;
  firstMs: number;
  lastMs: number;
};

/** One frame of a pin's waveform, kept for the logic analyser. */
export type WaveSlice = PinEdges & { from: number; to: number; changes: number };

/** What changed between two stops of the chip: the "What this line did" box. */
export type StopReport = {
  elapsedMs: number;
  registers: {
    id: string;
    name: string;
    from: string;
    to: string;
    /** Changed fields, e.g. { name: "DDB5", from: "0", to: "1" }. */
    fields: { name: string; from: string; to: string }[];
  }[];
  pins: { name: string; from: string; to: string }[];
  events: { name: string; count: number }[];
};

/** How much chip time the logic analyser keeps. */
export const HISTORY_MS = 5000;
const RATE_WINDOW_MS = 1000;
const MAX_CHANGES = 100;

const hex = (v: number, size: 8 | 16 | 32) =>
  `0x${v
    .toString(16)
    .toUpperCase()
    .padStart(size / 4, '0')}`;
const bit = (v: number, n: number) => (v >> n) & 1;

/** What makes each block count as switched on, from its registers (PRR bits switch blocks off). */
type OnRule = (r: (id: string) => number, running: boolean) => boolean;

const ATMEGA_ON_RULES: Record<string, OnRule> = {
  cpu: (_, running) => running,
  flash: (_, running) => running,
  clock: (_, running) => running,
  timer0: (r) => !bit(r('prr'), 5) && (r('tccr0b') & 7) !== 0,
  timer1: (r) => !bit(r('prr'), 3) && (r('tccr1b') & 7) !== 0,
  timer2: (r) => !bit(r('prr'), 6) && (r('tccr2b') & 7) !== 0,
  adc: (r) => !bit(r('prr'), 0) && !!bit(r('adcsra'), 7),
  usart0: (r) => !bit(r('prr'), 1) && (r('ucsr0b') & 0x18) !== 0,
  spi: (r) => !bit(r('prr'), 2) && !!bit(r('spcr'), 6),
  twi: (r) => !bit(r('prr'), 7) && !!bit(r('twcr'), 2),
  comparator: (r) => !bit(r('acsr'), 7) && (r('acsr') & 0x0c) !== 0,
  interrupts: (r) => (r('eimsk') & 3) !== 0 || (r('pcicr') & 7) !== 0,
  power: (r) => !!bit(r('smcr'), 0) || (r('wdtcsr') & 0x48) !== 0,
  // A port counts as on when any pin drives (DDR) or pulls up (PORT on an input).
  'port-b': (r) => r('ddrb') !== 0 || r('portb') !== 0,
  'port-c': (r) => r('ddrc') !== 0 || r('portc') !== 0,
  'port-d': (r) => r('ddrd') !== 0 || r('portd') !== 0,
};

/**
 * What the tracer needs to know about a chip beyond its registers: its clock, what makes each
 * block count as on, and which blocks a frame's events make active.
 */
export interface TraceProfile {
  clockHz: number;
  onRules: Record<string, OnRule>;
  /** Blocks to light as active for what happened in a frame (beyond interrupt vectors). */
  active(frame: UnoFrame, changed: Map<string, number>): string[];
}

/** The ATmega328P on the Uno. */
export const ATMEGA328P_PROFILE: TraceProfile = {
  clockHz: CLOCK_HZ,
  onRules: ATMEGA_ON_RULES,
  active(frame, changed) {
    const out: string[] = [];
    for (const pin of frame.pins) if (pin.changes) out.push(`port-${pin.name[1]!.toLowerCase()}`);
    if (frame.serialOut) out.push('usart0');
    if (['eecr', 'eedr', 'eear'].some((id) => changed.has(id))) out.push('eeprom');
    return out;
  },
};

/**
 * The page's view of what the chip is doing, built from the simulator's frames: block states,
 * live register values and which bits just changed, event rates, recent changes, and the last
 * few seconds of every pin's waveform.
 */
export class Trace {
  /** Registers in the order the simulator reports them. */
  readonly traced: TracedRegister[];
  private readonly registers: ChipRegister[];
  values = new Map<string, number>();
  /** Bits that changed in the latest frame, by register id. */
  changedBits = new Map<string, number>();
  blocks = new Map<string, BlockState>();
  /** Last interrupt vector the CPU entered, for the interrupts block. */
  lastVector: string | null = null;
  timeMs = 0;
  changes: ChangeEntry[] = [];
  private rateFrames: {
    timeMs: number;
    spanMs: number;
    flags: Record<string, number>;
    entered: Record<string, number>;
  }[] = [];
  private waves = new Map<string, WaveSlice[]>();
  private lastPin = new Map<string, string>();
  /** State at the last stop, to report what changed since. */
  private stopValues = new Map<string, number>();
  private stopPins = new Map<string, string>();
  private stopEvents = new Map<string, number>();
  private stopMs = 0;
  version = 0;

  constructor(
    chip: Chip,
    readonly profile: TraceProfile = ATMEGA328P_PROFILE,
  ) {
    this.registers = chip.registers;
    this.traced = chip.registers.map((r) => ({ address: parseInt(r.address, 16), size: r.size }));
  }

  get clockHz() {
    return this.profile.clockHz;
  }

  reset() {
    this.values = new Map();
    this.changedBits = new Map();
    this.blocks = new Map();
    this.lastVector = null;
    this.changes = [];
    this.rateFrames = [];
    this.waves = new Map();
    this.lastPin = new Map();
    this.timeMs = 0;
    this.stopValues = new Map();
    this.stopPins = new Map();
    this.stopEvents = new Map();
    this.stopMs = 0;
    this.version++;
  }

  /** Takes the current state as the baseline for the next stop report. */
  markStop() {
    this.stopValues = new Map(this.values);
    this.stopPins = new Map(this.lastPin);
    this.stopEvents = new Map();
    this.stopMs = this.timeMs;
  }

  /** What changed since the last `markStop()`. */
  stopReport(): StopReport {
    const registers: StopReport['registers'] = [];
    for (const reg of this.registers) {
      const now = this.values.get(reg.id);
      const then = this.stopValues.get(reg.id) ?? 0;
      if (now === undefined || now === then) continue;
      const fields = reg.bits.flatMap((f) => {
        const w = f.width ?? 1;
        // Unsigned, so a 32-bit field (or bit 31) masks correctly.
        const mask = (w >= 32 ? 0xffffffff : ((1 << w) - 1) << f.bit) >>> 0;
        if (!((now ^ then) & mask) || f.reserved) return [];
        const fmt = (v: number) => ((v & mask) >>> f.bit).toString(2).padStart(w, '0');
        return [{ name: f.name ?? '', from: fmt(then), to: fmt(now) }];
      });
      registers.push({
        id: reg.id,
        name: reg.name,
        from: hex(then, reg.size),
        to: hex(now, reg.size),
        fields,
      });
    }
    const pins = [...this.lastPin]
      .filter(([name, now]) => this.stopPins.has(name) && this.stopPins.get(name) !== now)
      .map(([name, to]) => ({ name, from: this.stopPins.get(name)!, to }));
    const events = [...this.stopEvents]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
    return { elapsedMs: this.timeMs - this.stopMs, registers, pins, events };
  }

  push(frame: UnoFrame, running: boolean) {
    // A frame from before the last reset means the chip started again.
    if (frame.timeMs < this.timeMs) this.reset();
    const t = frame.timeMs;
    const spanMs = ((frame.cycles - frame.startCycles) / this.clockHz) * 1000;
    this.timeMs = t;

    // Registers: values, changed bits, and folded change entries.
    const changed = new Map<string, number>();
    this.registers.forEach((reg, i) => {
      const value = frame.regs[i];
      if (value === undefined) return;
      const old = this.values.get(reg.id);
      if (old !== undefined && old !== value) {
        changed.set(reg.id, old ^ value);
        this.note(reg.id, reg.name, hex(old, reg.size), hex(value, reg.size), t);
      }
      this.values.set(reg.id, value);
    });
    this.changedBits = changed;

    // Pins: note mode and PWM changes, and keep the waveform.
    for (const pin of frame.pins) {
      const now =
        pin.mode !== 'output'
          ? pin.mode === 'pullup'
            ? 'input with pull-up'
            : 'input'
          : pin.pwm
            ? 'PWM'
            : pin.high
              ? 'high'
              : 'low';
      const before = this.lastPin.get(pin.name);
      if (before !== undefined && before !== now)
        this.note(`pin:${pin.name}`, pin.name, before, now, t);
      this.lastPin.set(pin.name, now);
      const e = frame.edges[pin.name];
      const slices = this.waves.get(pin.name) ?? [];
      slices.push({
        from: frame.startCycles,
        to: frame.cycles,
        start: e ? e.start : pin.high,
        times: e?.times ?? [],
        band: e?.band,
        changes: pin.changes,
      });
      const oldest = frame.cycles - (HISTORY_MS / 1000) * this.clockHz;
      while (slices.length && slices[0]!.to < oldest) slices.shift();
      this.waves.set(pin.name, slices);
    }

    for (const [n, c] of Object.entries(frame.entered))
      this.stopEvents.set(n, (this.stopEvents.get(n) ?? 0) + c);

    // Event rates over the last second of chip time.
    this.rateFrames.push({ timeMs: t, spanMs, flags: frame.flags, entered: frame.entered });
    while (this.rateFrames.length && this.rateFrames[0]!.timeMs < t - RATE_WINDOW_MS)
      this.rateFrames.shift();

    // Blocks.
    const r = (id: string) => this.values.get(id) ?? 0;
    const blocks = new Map<string, BlockState>();
    for (const [id, rule] of Object.entries(this.profile.onRules))
      blocks.set(id, rule(r, running) ? 'on' : 'off');
    const activate = (id: string) => blocks.set(id, 'active');
    for (const name of [...Object.keys(frame.flags), ...Object.keys(frame.entered)]) {
      const v = vectorByName.get(name);
      if (v) activate(v.block);
    }
    const enteredNames = Object.keys(frame.entered);
    if (enteredNames.length) {
      activate('interrupts');
      this.lastVector = enteredNames.at(-1)!;
    }
    for (const id of this.profile.active(frame, changed)) activate(id);
    this.blocks = blocks;
    this.version++;
  }

  private note(key: string, label: string, from: string, to: string, t: number) {
    const i = this.changes.findIndex((c) => c.key === key);
    if (i >= 0) {
      const entry = this.changes[i]!;
      this.changes.splice(i, 1);
      this.changes.unshift({ ...entry, to, count: entry.count + 1, lastMs: t });
    } else {
      this.changes.unshift({ key, label, from, to, count: 1, firstMs: t, lastMs: t });
      if (this.changes.length > MAX_CHANGES) this.changes.pop();
    }
  }

  /** Events per second over the last second of chip time: flags raised and routines run. */
  rates(): { name: string; flags: number; entered: number }[] {
    const span = Math.max(
      1,
      this.rateFrames.reduce((s, f) => s + f.spanMs, 0),
    );
    const totals = new Map<string, { flags: number; entered: number }>();
    for (const f of this.rateFrames) {
      for (const [n, c] of Object.entries(f.flags)) {
        const t = totals.get(n) ?? { flags: 0, entered: 0 };
        t.flags += c;
        totals.set(n, t);
      }
      for (const [n, c] of Object.entries(f.entered)) {
        const t = totals.get(n) ?? { flags: 0, entered: 0 };
        t.entered += c;
        totals.set(n, t);
      }
    }
    const perSecond = (n: number) => (n * 1000) / span;
    return [...totals]
      .map(([name, t]) => ({ name, flags: perSecond(t.flags), entered: perSecond(t.entered) }))
      .sort((a, b) => b.flags + b.entered - (a.flags + a.entered));
  }

  /** The kept waveform of a pin, oldest first. */
  wave(pin: string): WaveSlice[] {
    return this.waves.get(pin) ?? [];
  }

  value(id: string) {
    return this.values.get(id);
  }
}

/**
 * Frequency and duty cycle of a waveform between two clock cycles, as the logic analyser shows
 * them. Frames kept only as a band (too fast to keep every edge) count with their duty cycle and
 * change count.
 */
export function waveStats(
  slices: WaveSlice[],
  from: number,
  to: number,
  /** The chip's clock, to turn cycles into hertz. */
  clockHz: number = CLOCK_HZ,
): { hz: number | null; duty: number } {
  let high = 0;
  let rises = 0;
  let total = 0;
  let firstRise = -1;
  let lastRise = -1;
  let banded = false;
  for (const s of slices) {
    const a = Math.max(s.from, from);
    const b = Math.min(s.to, to);
    if (b <= a) continue;
    total += b - a;
    if (s.band !== undefined) {
      banded = true;
      high += s.band * (b - a);
      rises += (s.changes / 2) * ((b - a) / Math.max(1, s.to - s.from));
      continue;
    }
    let level = s.start;
    let at = s.from;
    for (const time of [...s.times, s.to]) {
      const x = Math.max(at, a);
      const y = Math.min(time, b);
      if (level && y > x) high += y - x;
      if (time === s.to) break;
      level = !level;
      if (level && time >= a && time <= b) {
        rises++;
        if (firstRise < 0) firstRise = time;
        lastRise = time;
      }
      at = time;
    }
  }
  const duty = total ? high / total : 0;
  let hz: number | null = null;
  if (!banded && firstRise >= 0 && lastRise > firstRise && rises >= 2)
    hz = ((rises - 1) * clockHz) / (lastRise - firstRise);
  else if (rises >= 2 && total) hz = (rises * clockHz) / total;
  return { hz, duty };
}

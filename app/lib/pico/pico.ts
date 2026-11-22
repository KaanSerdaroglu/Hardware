import { GPIOPinState, RP2040, Simulator, type StateMachine } from 'rp2040js';
import {
  EDGE_LIMIT,
  type PinEdges,
  type PinFrame,
  type TracedRegister,
  type UnoFrame,
} from '../sim/constants';

/** The Pico's system clock as pico-sdk sets it up: 125 MHz. */
export const PICO_CLOCK_HZ = 125_000_000;
const NANOS_PER_CYCLE = 1e9 / PICO_CLOCK_HZ;
/** Where flash appears in the RP2040's address space (XIP). */
export const FLASH_BASE = 0x10000000;
export const FLASH_BYTES = 2 * 1024 * 1024;
/** GPIO 0 to 29; the Pico brings out 0-22 and 26-28, and uses 23-25 and 29 itself. */
export const GPIO_COUNT = 30;
/** The on-board LED's pin. */
export const LED_GPIO = 25;
/** The ROM stub that stands in for its left-out float routines breaks with this code. */
export const MISSING_FLOAT_BKPT = 0xf1;
/** The event name a call into the missing float routines stops the chip with. */
export const MISSING_FLOAT_EVENT = 'rom-float';
const PWM_TOGGLES = 4;
/** ADC input 4 is the temperature sensor; 0.706 V is 27 °C (RP2040 datasheet, 4.9.5). */
export const TEMP_CHANNEL = 4;
export const voltsAtCelsius = (c: number) => 0.706 - (c - 27) * 0.001721;

type Tracker = {
  high: boolean;
  since: number;
  highCycles: number;
  toggles: number;
  start: boolean;
  times: number[];
};

/** A PIO state machine's next due cycle, kept by us so PIO runs in simulated time. */
type Machine = { sm: StateMachine; due: number };

/**
 * A Raspberry Pi Pico as far as the program can tell: the RP2040 from rp2040js, with its boot ROM,
 * running a program from flash. Like the Uno class: pins are tracked so a frame can say how long
 * each was high, and the program can be followed line by line.
 *
 * Time is simulated: every instruction advances the clock by its cycles, a sleeping core jumps to
 * the next timer alarm, and the PIO state machines are stepped here in step with the clock (one
 * step per divided PIO clock cycle, held for an instruction's delay), not on their own timer.
 */
export class Pico {
  readonly mcu: RP2040;
  readonly clock: Simulator['clock'];
  private readonly trackers = new Map<string, Tracker>();
  private frameStart = 0;
  private serialOut = '';
  private readonly registers: TracedRegister[];
  private tripped: string | null = null;
  private machines: Machine[] = [];
  private lineAt = new Map<number, number>();
  private rowAddrs: number[] = [];
  private lastLine: number | null = null;
  private away = false;
  private lineStep: true | null = null;
  private breakpoints = new Set<number>();
  private runTo: number | null = null;
  private readonly inputs = new Map<string, boolean>();

  constructor(
    flash: Uint8Array,
    bootrom: Uint8Array,
    options: { registers?: TracedRegister[]; celsius?: number } = {},
  ) {
    this.registers = options.registers ?? [];
    // rp2040js's Simulator pairs an RP2040 with a simulation clock; its own run loop isn't used.
    const sim = new Simulator();
    this.clock = sim.clock;
    const mcu = sim.rp2040;
    this.mcu = mcu;
    mcu.logger = { debug() {}, info() {}, warn() {}, error() {} } as unknown as RP2040['logger'];
    mcu.loadBootrom(new Uint32Array(bootrom.buffer, bootrom.byteOffset, bootrom.byteLength / 4));
    // reset() clears flash, so the program goes in afterwards.
    mcu.reset();
    mcu.flash.set(flash.subarray(0, FLASH_BYTES));
    // Start at boot stage 2 in flash, as rp2040js's own runner does: the ROM's start-up probes
    // the flash chip over QSPI, which rp2040js does not emulate (docs/simulation-differences.md).
    mcu.core.PC = FLASH_BASE;
    mcu.onBreak = (code) => {
      this.tripped ??= code === MISSING_FLOAT_BKPT ? MISSING_FLOAT_EVENT : `break:${code}`;
    };
    mcu.uart[0]!.onByte = (v) => {
      this.serialOut += String.fromCharCode(v);
    };
    this.setCelsius(options.celsius ?? 27);
    // PIO runs on our clock, not on rp2040js's own timer.
    for (const pio of mcu.pio) {
      pio.run = () => {};
      this.machines.push(...pio.machines.map((sm) => ({ sm, due: 0 })));
    }
    for (let i = 0; i < GPIO_COUNT; i++) {
      // Chip pin names, as the Uno's simulator uses PB5: the board's labels are GP0, GP1, …
      const name = `GPIO${i}`;
      const pin = mcu.gpio[i]!;
      const t: Tracker = {
        high: this.levelOf(i),
        since: 0,
        highCycles: 0,
        toggles: 0,
        start: false,
        times: [],
      };
      t.start = t.high;
      this.trackers.set(name, t);
      pin.addListener(() => {
        const high = this.levelOf(i);
        if (high === t.high) return;
        const now = this.cycles;
        if (t.high) t.highCycles += now - Math.max(t.since, this.frameStart);
        t.high = high;
        t.since = now;
        t.toggles++;
        if (t.times.length <= EDGE_LIMIT) t.times.push(now);
      });
    }
  }

  get cycles() {
    return Math.round(this.clock.nanos / NANOS_PER_CYCLE);
  }

  get timeMs() {
    return this.clock.nanos / 1e6;
  }

  private levelOf(i: number) {
    const state = this.mcu.gpio[i]!.value;
    if (state === GPIOPinState.High) return true;
    if (state === GPIOPinState.Low) return false;
    return this.mcu.gpio[i]!.inputValue;
  }

  /**
   * Runs whole instructions until at least `cycles` more clock cycles have passed, or until a
   * line stop or a break stops it. Returns what stopped it.
   */
  run(cycles: number): string | null {
    const end = this.clock.nanos + cycles * NANOS_PER_CYCLE;
    while (this.clock.nanos < end) {
      this.step(end);
      if (this.tripped) return this.takeTrip();
    }
    return null;
  }

  /** Runs one instruction (or, while the core sleeps, up to its next event, but not past `until`). */
  step(until = Infinity) {
    const { core } = this.mcu;
    const clock = this.clock;
    const enabled = this.machines.filter((m) => m.sm.enabled);
    if (core.waiting) {
      // Jump to whichever comes first: a timer alarm, a PIO step, or the end of this run.
      let next = clock.nanos + clock.nanosToNextAlarm;
      for (const m of enabled) next = Math.min(next, Math.max(m.due, clock.nanos));
      next = Math.min(next, until);
      if (next > clock.nanos) clock.tick(next - clock.nanos);
      else if (!enabled.length && !isFinite(clock.nanosToNextAlarm)) clock.tick(NANOS_PER_CYCLE);
    } else {
      const cycles = core.executeInstruction();
      clock.tick(cycles * NANOS_PER_CYCLE);
      if (this.rowAddrs.length) this.trackLine(core.PC);
    }
    if (enabled.length) this.stepPio(enabled);
  }

  /** Steps every enabled state machine whose turn has come, each at its own divided clock. */
  private stepPio(enabled: Machine[]) {
    const now = this.clock.nanos;
    let stepped = false;
    for (const m of enabled) {
      const div = Math.max(1, m.sm.clockDivInt + m.sm.clockDivFrac / 256);
      if (m.due < now - div * NANOS_PER_CYCLE * 1000) m.due = now; // just enabled
      while (m.due <= now) {
        const before = m.sm.cycles;
        m.sm.step();
        // An instruction's [delay] holds the machine for that many more PIO cycles.
        const took = Math.max(1, m.sm.cycles - before);
        m.due += took * div * NANOS_PER_CYCLE;
        stepped = true;
      }
    }
    if (stepped) for (const pio of this.mcu.pio) pio.checkChangedPins();
  }

  private trackLine(pc: number) {
    const line = this.lineAt.get(pc);
    if (line === undefined) {
      if (!this.inSketch(pc)) this.away = true;
      return;
    }
    const arrived = line !== this.lastLine || this.away;
    this.away = false;
    if (!arrived) return;
    this.lastLine = line;
    if (this.lineStep || this.runTo === line) {
      this.lineStep = null;
      this.runTo = null;
      this.tripped ??= `line:${line}`;
    } else if (this.breakpoints.has(line)) this.tripped ??= `line:${line}`;
  }

  private inSketch(pc: number) {
    const rows = this.rowAddrs;
    if (pc < rows[0]! || pc > rows[rows.length - 1]! + 64) return false;
    let lo = 0;
    let hi = rows.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (rows[mid]! <= pc) lo = mid;
      else hi = mid - 1;
    }
    const next = rows[lo + 1];
    return next === undefined || next - rows[lo]! < 256;
  }

  /** Loads the program's line table: [byte address, line] pairs from the build. */
  setLines(rows: [number, number][]) {
    this.lineAt = new Map(rows);
    this.rowAddrs = [...this.lineAt.keys()].sort((a, b) => a - b);
  }

  armLineStep() {
    this.lineStep = true;
    this.away = false;
  }

  armRunTo(line: number) {
    this.runTo = line;
  }

  setBreakpoints(lines: number[]) {
    this.breakpoints = new Set(lines);
  }

  private takeTrip() {
    const name = this.tripped;
    this.tripped = null;
    return name;
  }

  /** The Pico's events aren't traced yet: "pause on" has nothing to arm. */
  setPauseOn(names: string[]) {
    void names;
  }

  /** Sends text to UART0, as if typed into the serial monitor. */
  sendSerial(text: string) {
    for (const ch of text) this.mcu.uart[0]!.feedByte(ch.charCodeAt(0) & 0xff);
  }

  /** Sets the voltage on ADC input 0..3 (GP26..GP29), 0..3.3 V. */
  setAnalog(channel: number, volts: number) {
    if (channel < 0 || channel > 3) return;
    this.mcu.adc.channelValues[channel] = Math.round(
      (Math.max(0, Math.min(3.3, volts)) / 3.3) * 4095,
    );
  }

  /** Sets the chip's temperature, which the sensor on ADC input 4 reads. */
  setCelsius(celsius: number) {
    this.mcu.adc.channelValues[TEMP_CHANNEL] = Math.round((voltsAtCelsius(celsius) / 3.3) * 4095);
  }

  /** Drives a pin ("GPIO15") from outside (true high, false low), or lets it go (undefined). */
  setInput(pin: string, level: boolean | undefined) {
    const i = Number(pin.replace(/^GPIO/, ''));
    if (!(i >= 0 && i < GPIO_COUNT)) return;
    if (level === undefined) this.inputs.delete(pin);
    else this.inputs.set(pin, level);
    const p = this.mcu.gpio[i]!;
    p.setInputValue(level ?? (p.pullupEnabled && !p.pulldownEnabled));
  }

  /** Collects what happened since the last frame and starts a new one. */
  frame(pausedOn: string | null = null): UnoFrame {
    const now = this.cycles;
    const span = Math.max(1, now - this.frameStart);
    const pins: PinFrame[] = [];
    const edges: Record<string, PinEdges> = {};
    for (const [name, t] of this.trackers) {
      const state = this.mcu.gpio[Number(name.slice(4))]!.value;
      const output = state === GPIOPinState.High || state === GPIOPinState.Low;
      const highCycles = t.highCycles + (t.high ? now - Math.max(t.since, this.frameStart) : 0);
      const duty = Math.min(1, highCycles / span);
      pins.push({
        name,
        mode: output
          ? 'output'
          : state === GPIOPinState.InputPullUp
            ? 'pullup'
            : state === GPIOPinState.InputPullDown
              ? 'pulldown'
              : 'input',
        high: t.high,
        duty,
        pwm: t.toggles >= PWM_TOGGLES && duty > 0 && duty < 1,
        changes: t.toggles,
      });
      if (t.toggles)
        edges[name] =
          t.times.length > EDGE_LIMIT
            ? { start: t.start, times: [], band: duty }
            : { start: t.start, times: t.times };
      t.highCycles = 0;
      t.toggles = 0;
      t.since = Math.max(t.since, now);
      t.start = t.high;
      t.times = [];
    }
    const regs = this.registers.map((r) => this.mcu.readUint32(r.address) >>> 0);
    const led = pins[LED_GPIO]!;
    const frame: UnoFrame = {
      timeMs: this.timeMs,
      cycles: now,
      pins,
      serialOut: this.serialOut,
      leds: { LED: led.mode === 'output' ? led.duty : 0 },
      startCycles: this.frameStart,
      regs,
      flags: {},
      entered: {},
      edges,
      pausedOn,
      line: this.lastLine,
    };
    this.serialOut = '';
    this.frameStart = now;
    return frame;
  }
}

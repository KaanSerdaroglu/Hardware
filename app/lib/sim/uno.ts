import {
  adcConfig,
  avrInstruction,
  AVRADC,
  AVRClock,
  AVREEPROM,
  AVRIOPort,
  AVRSPI,
  AVRTimer,
  AVRTWI,
  AVRUSART,
  AVRWatchdog,
  clockConfig,
  CPU,
  EEPROMMemoryBackend,
  eepromConfig,
  PinState,
  portBConfig,
  portCConfig,
  portDConfig,
  spiConfig,
  timer0Config,
  timer1Config,
  timer2Config,
  twiConfig,
  usart0Config,
  watchdogConfig,
} from 'avr8js';
import { vectorByAddress, vectorByName } from './vectors';

/** The Uno's clock: the 16 MHz resonator. */
export const CLOCK_HZ = 16_000_000;

export type PortName = 'B' | 'C' | 'D';
/** Port pins that exist on the ATmega328P in its 28-pin package. */
export const PORT_PINS: Record<PortName, number> = { B: 8, C: 7, D: 8 };

/** What one pin did during a frame. */
export type PinFrame = {
  /** Chip pin name, e.g. "PB5". */
  name: string;
  mode: 'output' | 'input' | 'pullup';
  /** Level at the end of the frame. */
  high: boolean;
  /** Share of the frame the pin spent high, 0..1. */
  duty: number;
  /** Switching fast enough to count as PWM rather than an on/off level. */
  pwm: boolean;
  /** How many times the pin changed during the frame. */
  changes: number;
};

/**
 * A pin's waveform during one frame, for the logic analyser: its level at the start and the clock
 * cycle of every change. A pin that changed more than EDGE_LIMIT times keeps only its duty cycle.
 */
export type PinEdges = { start: boolean; times: number[]; band?: number };

/** A register the tracer reads every frame: data address and width. */
export type TracedRegister = { address: number; size: 8 | 16 };

export type UnoFrame = {
  /** Simulated time since reset, in milliseconds. */
  timeMs: number;
  cycles: number;
  pins: PinFrame[];
  /** Text the sketch sent over serial since the last frame. */
  serialOut: string;
  /** On-board LEDs, brightness 0..1. */
  leds: { L: number; TX: number; RX: number; ON: number };
  /** Frame start, in clock cycles. */
  startCycles: number;
  /** Values of the traced registers at the end of the frame, in the order they were given. */
  regs: number[];
  /** Interrupt flags raised during the frame, by vector name ("TIMER0_OVF"), enabled or not. */
  flags: Record<string, number>;
  /** Interrupt routines the CPU entered during the frame, by vector name. */
  entered: Record<string, number>;
  /** Pins that changed during the frame, by chip pin name. */
  edges: Record<string, PinEdges>;
  /** The event that stopped the chip, when "pause on" caught one. */
  pausedOn: string | null;
};

/** How long TX and RX stay lit after a byte, like the USB chip's activity blink (simulated time). */
const ACTIVITY_MS = 15;
/** A pin that toggles at least this often within one frame is shown as PWM. */
const PWM_TOGGLES = 4;
/** Most pin changes kept per pin per frame for the logic analyser. */
export const EDGE_LIMIT = 2000;

type Tracker = {
  high: boolean;
  since: number;
  highCycles: number;
  toggles: number;
  start: boolean;
  times: number[];
};

/**
 * An Arduino Uno as far as the sketch can tell: the ATmega328P's CPU and peripherals from avr8js,
 * running a program, with the outside world limited to what the parts tray and serial monitor
 * provide. Pins are tracked so a frame can say how long each one was high.
 */
export class Uno {
  readonly cpu: CPU;
  readonly ports: Record<PortName, AVRIOPort>;
  readonly usart: AVRUSART;
  readonly adc: AVRADC;
  readonly timers: AVRTimer[];
  private readonly trackers = new Map<string, Tracker>();
  private frameStart = 0;
  private serialOut = '';
  private rxQueue: number[] = [];
  private lastTx = -Infinity;
  private lastRx = -Infinity;
  /** Input levels set from outside (buttons), by pin name. */
  private readonly inputs = new Map<string, boolean>();
  private readonly registers: TracedRegister[];
  private flags: Record<string, number> = {};
  private entered: Record<string, number> = {};
  /** Events that stop the chip ("pause on"), by vector name. */
  private pauseOn = new Set<string>();
  private tripped: string | null = null;

  constructor(flash: Uint8Array, options: { registers?: TracedRegister[] } = {}) {
    this.registers = options.registers ?? [];
    this.cpu = new CPU(new Uint16Array(flash.buffer.slice(0, flash.byteLength)));
    const cpu = this.cpu;
    this.timers = [timer0Config, timer1Config, timer2Config].map((c) => new AVRTimer(cpu, c));
    this.ports = {
      B: new AVRIOPort(cpu, portBConfig),
      C: new AVRIOPort(cpu, portCConfig),
      D: new AVRIOPort(cpu, portDConfig),
    };
    this.usart = new AVRUSART(cpu, usart0Config, CLOCK_HZ);
    this.adc = new AVRADC(cpu, adcConfig);
    const clock = new AVRClock(cpu, CLOCK_HZ, clockConfig);
    new AVREEPROM(cpu, new EEPROMMemoryBackend(1024), eepromConfig);
    new AVRSPI(cpu, spiConfig, CLOCK_HZ);
    new AVRTWI(cpu, twiConfig, CLOCK_HZ);
    new AVRWatchdog(cpu, watchdogConfig, clock);

    // Every peripheral raises its interrupt flags through this one method, so wrapping it shows
    // each overflow, compare match, conversion and serial event, enabled or not.
    const raise = cpu.setInterruptFlag.bind(cpu);
    cpu.setInterruptFlag = (interrupt) => {
      const vector = vectorByAddress.get(interrupt.address);
      if (vector) {
        this.flags[vector.name] = (this.flags[vector.name] ?? 0) + 1;
        if (this.pauseOn.has(vector.name)) this.tripped ??= vector.name;
      }
      raise(interrupt);
    };

    this.usart.onByteTransmit = (byte) => {
      this.serialOut += String.fromCharCode(byte);
      this.lastTx = cpu.cycles;
    };
    this.usart.onRxComplete = () => this.feedRx();

    for (const [port, count] of Object.entries(PORT_PINS) as [PortName, number][]) {
      for (let i = 0; i < count; i++)
        this.trackers.set(`P${port}${i}`, {
          high: false,
          since: 0,
          highCycles: 0,
          toggles: 0,
          start: false,
          times: [],
        });
      this.ports[port].addListener((value, old) => {
        const changed = value ^ old;
        for (let i = 0; i < count; i++) {
          if (!(changed & (1 << i))) continue;
          const t = this.trackers.get(`P${port}${i}`)!;
          if (t.high) t.highCycles += cpu.cycles - t.since;
          t.high = !!(value & (1 << i));
          t.since = cpu.cycles;
          t.toggles++;
          if (t.times.length <= EDGE_LIMIT) t.times.push(cpu.cycles);
        }
      });
    }
    // Analog inputs float at 0 V until a part drives them.
    for (let ch = 0; ch < 6; ch++) this.adc.channelValues[ch] = 0;
  }

  /**
   * Runs whole instructions until at least `cycles` more clock cycles have passed, or until a
   * "pause on" event happens. Returns that event's name, if one stopped it.
   */
  run(cycles: number): string | null {
    const cpu = this.cpu;
    const end = cpu.cycles + cycles;
    while (cpu.cycles < end) {
      this.step();
      if (this.tripped) return this.takeTrip();
    }
    return null;
  }

  /** Runs exactly one instruction. */
  step() {
    const cpu = this.cpu;
    avrInstruction(cpu);
    cpu.tick();
    // An interrupt jumps straight to its vector, at the bottom of program memory.
    if (cpu.pc > 0 && cpu.pc <= 0x32 && !(cpu.pc & 1)) {
      const vector = vectorByAddress.get(cpu.pc);
      if (vector) this.entered[vector.name] = (this.entered[vector.name] ?? 0) + 1;
    }
  }

  private takeTrip() {
    const name = this.tripped;
    this.tripped = null;
    return name;
  }

  /** Stops the chip at the next of these events (vector names); an empty list disarms it. */
  setPauseOn(names: string[]) {
    this.pauseOn = new Set(names.filter((n) => vectorByName.has(n)));
    this.tripped = null;
  }

  get timeMs() {
    return (this.cpu.cycles / CLOCK_HZ) * 1000;
  }

  /** Sends text to the sketch, as if typed into the serial monitor. */
  sendSerial(text: string) {
    for (const ch of text) this.rxQueue.push(ch.charCodeAt(0) & 0xff);
    this.feedRx();
  }

  private feedRx() {
    if (!this.rxQueue.length || this.usart.rxBusy || !this.usart.rxEnable) return;
    this.usart.writeByte(this.rxQueue.shift()!);
    this.lastRx = this.cpu.cycles;
  }

  /** Sets the voltage on analog input A0..A5 (0..5 V). */
  setAnalog(channel: number, volts: number) {
    this.adc.channelValues[channel] = Math.max(0, Math.min(5, volts));
  }

  /**
   * Sets what an outside part drives onto a pin: true for high, false for low, undefined to let
   * go (the pin then reads its pull-up, if enabled, or low).
   */
  setInput(pin: string, level: boolean | undefined) {
    if (level === undefined) this.inputs.delete(pin);
    else this.inputs.set(pin, level);
    this.applyInput(pin);
  }

  private applyInput(pin: string) {
    const port = this.ports[pin[1] as PortName];
    const index = Number(pin[2]);
    const driven = this.inputs.get(pin);
    const pullup = port.pinState(index) === PinState.InputPullUp;
    port.setPin(index, driven ?? pullup);
  }

  /** Collects what happened since the last frame and starts a new one. */
  frame(pausedOn: string | null = null): UnoFrame {
    const now = this.cpu.cycles;
    const span = Math.max(1, now - this.frameStart);
    // Released inputs follow the pull-up, which the sketch may have just switched on.
    for (const pin of this.trackers.keys()) if (!this.inputs.has(pin)) this.applyInput(pin);
    const pins: PinFrame[] = [];
    const edges: Record<string, PinEdges> = {};
    for (const [name, t] of this.trackers) {
      const port = this.ports[name[1] as PortName];
      const index = Number(name[2]);
      const state = port.pinState(index);
      // Outputs show what the chip drives; inputs show what the PIN register reads.
      const high =
        state === PinState.High ||
        (state !== PinState.Low && !!(this.cpu.data[port.portConfig.PIN]! & (1 << index)));
      const highCycles = t.highCycles + (t.high ? now - Math.max(t.since, this.frameStart) : 0);
      const duty = Math.min(1, highCycles / span);
      pins.push({
        name,
        mode:
          state === PinState.Input ? 'input' : state === PinState.InputPullUp ? 'pullup' : 'output',
        high,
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
    const data = this.cpu.data;
    const regs = this.registers.map((r) =>
      r.size === 16 ? data[r.address]! | (data[r.address + 1]! << 8) : data[r.address]!,
    );
    const msAgo = (cycle: number) => ((now - cycle) / CLOCK_HZ) * 1000;
    const pb5 = pins.find((p) => p.name === 'PB5')!;
    const frame: UnoFrame = {
      timeMs: this.timeMs,
      cycles: now,
      pins,
      serialOut: this.serialOut,
      leds: {
        // L is driven from D13 through a buffer, so it follows PB5 whenever PB5 is an output.
        L: pb5.mode === 'output' ? pb5.duty : 0,
        TX: msAgo(this.lastTx) < ACTIVITY_MS ? 1 : 0,
        RX: msAgo(this.lastRx) < ACTIVITY_MS ? 1 : 0,
        ON: 1,
      },
      startCycles: this.frameStart,
      regs,
      flags: this.flags,
      entered: this.entered,
      edges,
      pausedOn,
    };
    this.serialOut = '';
    this.frameStart = now;
    this.flags = {};
    this.entered = {};
    return frame;
  }
}

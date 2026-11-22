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

export {
  CLOCK_HZ,
  EDGE_LIMIT,
  PORT_PINS,
  type PinEdges,
  type PinFrame,
  type PortName,
  type TracedRegister,
  type UnoFrame,
} from './constants';
import {
  CLOCK_HZ,
  EDGE_LIMIT,
  PORT_PINS,
  type PinEdges,
  type PinFrame,
  type PortName,
  type TracedRegister,
  type UnoFrame,
} from './constants';

/** How long TX and RX stay lit after a byte, like the USB chip's activity blink (simulated time). */
const ACTIVITY_MS = 15;
/** A pin that toggles at least this often within one frame is shown as PWM. */
const PWM_TOGGLES = 4;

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
  readonly spi: AVRSPI;
  /**
   * Bytes the SPI block has started sending: value, the cycle it started, and SPCR at that time
   * (mode, bit order, clock rate). avr8js times the transfer but does not drive SCK and MOSI.
   */
  readonly spiSent: { value: number; cycle: number; spcr: number; spsr: number }[] = [];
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
  /** Every interrupt flag raised since the start, by vector name (never reset). */
  readonly flagTotals: Record<string, number> = {};
  private entered: Record<string, number> = {};
  /** Events that stop the chip ("pause on"), by vector name. */
  private pauseOn = new Set<string>();
  private tripped: string | null = null;
  /** The sketch's line table: word address → line, and the sorted addresses. */
  private lineAt = new Map<number, number>();
  private rowAddrs: number[] = [];
  private lastLine: number | null = null;
  /** True once the CPU has run code outside the sketch since it last reached a line. */
  private away = false;
  private lineStep: true | null = null;
  private breakpoints = new Set<number>();
  /** A one-off stop: the next time the sketch reaches this line. */
  private runTo: number | null = null;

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
    this.spi = new AVRSPI(cpu, spiConfig, CLOCK_HZ);
    const send = this.spi.onByte.bind(this.spi);
    this.spi.onByte = (value) => {
      this.spiSent.push({
        value,
        cycle: cpu.cycles,
        spcr: cpu.data[spiConfig.SPCR]!,
        spsr: cpu.data[spiConfig.SPSR]!,
      });
      if (this.spiSent.length > 64) this.spiSent.shift();
      send(value);
    };
    new AVRTWI(cpu, twiConfig, CLOCK_HZ);
    new AVRWatchdog(cpu, watchdogConfig, clock);

    // Every peripheral raises its interrupt flags through this one method, so wrapping it shows
    // each overflow, compare match, conversion and serial event, enabled or not.
    const raise = cpu.setInterruptFlag.bind(cpu);
    cpu.setInterruptFlag = (interrupt) => {
      const vector = vectorByAddress.get(interrupt.address);
      if (vector) {
        this.flags[vector.name] = (this.flags[vector.name] ?? 0) + 1;
        this.flagTotals[vector.name] = (this.flagTotals[vector.name] ?? 0) + 1;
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
    if (this.rowAddrs.length) this.trackLine(cpu.pc);
  }

  /**
   * Follows the program through the sketch's lines. A line counts as reached when the CPU lands
   * on one of its line-table addresses after another line, or after running other code (a call
   * into the Arduino core, an interrupt, or the next turn of loop()).
   */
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

  /** True while the CPU is inside the sketch's own code (between its line-table rows). */
  private inSketch(pc: number) {
    const rows = this.rowAddrs;
    if (pc < rows[0]! || pc > rows[rows.length - 1]! + 32) return false;
    let lo = 0;
    let hi = rows.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (rows[mid]! <= pc) lo = mid;
      else hi = mid - 1;
    }
    const next = rows[lo + 1];
    // A big gap between two rows is another function in between, not the sketch.
    return next === undefined || next - rows[lo]! < 128;
  }

  /** Loads the sketch's line table: [byte address, line] pairs from the build. */
  setLines(rows: [number, number][]) {
    this.lineAt = new Map(rows.map(([addr, line]) => [addr >> 1, line]));
    this.rowAddrs = [...this.lineAt.keys()].sort((a, b) => a - b);
  }

  /** Runs on until the sketch reaches its next line (see trackLine). */
  armLineStep() {
    this.lineStep = true;
    this.away = false;
  }

  /** Runs on until the sketch next reaches `line`. */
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
      line: this.lastLine,
    };
    this.serialOut = '';
    this.frameStart = now;
    this.flags = {};
    this.entered = {};
    return frame;
  }
}

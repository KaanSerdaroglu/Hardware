import type { FromWorker, Speed, ToWorker } from './protocol';
import { CLOCK_HZ, Uno, type TracedRegister, type UnoFrame } from './uno';

/** What the engine needs from a simulated board (the Uno, the Pico). */
export interface SimBoard {
  run(cycles: number): string | null;
  step(): void;
  setLines(rows: [number, number][]): void;
  armLineStep(): void;
  armRunTo(line: number): void;
  setBreakpoints(lines: number[]): void;
  setPauseOn(names: string[]): void;
  sendSerial(text: string): void;
  setAnalog(channel: number, volts: number): void;
  setInput(pin: string, level: boolean | undefined): void;
  frame(pausedOn?: string | null): UnoFrame;
}

/** Makes a board from a loaded program: its flash, the registers to trace, and a ROM if it has one. */
export type BoardFactory = (
  flash: Uint8Array,
  options: { registers: TracedRegister[]; rom?: Uint8Array },
) => SimBoard;

const makeUno: BoardFactory = (flash, { registers }) => new Uno(flash, { registers });

/** About one screen frame at 30 frames a second. */
const FRAME_MS = 33;
/** With speed "max", how long each slice may keep the worker busy. */
const MAX_SLICE_MS = 25;

/**
 * Runs a board (the Uno unless told otherwise) against the wall clock and reports a frame after
 * each slice. It is separate from the worker wrapper so tests can drive it with a fake clock and
 * timer.
 */
export class Engine {
  private uno: SimBoard | null = null;
  private flash: Uint8Array | null = null;
  private rom: Uint8Array | undefined;
  private running = false;
  private speed: Speed = 1;
  private last = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private analog = new Map<number, number>();
  private inputs = new Map<string, boolean | undefined>();
  private registers: TracedRegister[] = [];
  private pauseOn: string[] = [];
  private lines: [number, number][] = [];
  private breakpoints: number[] = [];

  constructor(
    private readonly post: (message: FromWorker) => void,
    private readonly now: () => number = () => performance.now(),
    private readonly schedule: (fn: () => void, ms: number) => ReturnType<typeof setTimeout> = (
      fn,
      ms,
    ) => setTimeout(fn, ms),
    private readonly create: BoardFactory = makeUno,
    /** The board's clock rate, which turns wall time into cycles to run. */
    private readonly clockHz: number = CLOCK_HZ,
  ) {}

  handle(message: ToWorker) {
    switch (message.type) {
      case 'load':
        this.flash = message.flash;
        this.rom = message.rom ?? this.rom;
        this.registers = message.registers ?? [];
        this.lines = [];
        this.running = false;
        this.analog.clear();
        this.inputs.clear();
        this.fresh();
        break;
      case 'reset':
        this.fresh();
        break;
      case 'run':
        if (!this.uno || this.running) break;
        this.running = true;
        this.last = this.now();
        this.loop();
        break;
      case 'pause':
        this.running = false;
        this.report();
        break;
      case 'step':
        if (!this.uno) break;
        this.running = false;
        if (message.unit === 'instruction') this.uno.step();
        else {
          const tripped = this.uno.run(this.clockHz / 1000);
          if (tripped) return this.report(tripped);
        }
        this.report();
        break;
      case 'lines':
        this.lines = message.rows;
        this.uno?.setLines(message.rows);
        break;
      case 'breakpoints':
        this.breakpoints = message.lines;
        this.uno?.setBreakpoints(message.lines);
        break;
      case 'stepLine':
        if (!this.uno || !this.lines.length) break;
        this.uno.armLineStep();
        if (!this.running) {
          this.running = true;
          this.last = this.now();
          this.loop();
        }
        break;
      case 'runToLine':
        if (!this.uno || !this.lines.length) break;
        this.uno.armRunTo(message.line);
        if (!this.running) {
          this.running = true;
          this.last = this.now();
          this.loop();
        }
        break;
      case 'pauseOn':
        this.pauseOn = message.events;
        this.uno?.setPauseOn(message.events);
        break;
      case 'speed':
        this.speed = message.speed;
        this.last = this.now();
        break;
      case 'serial':
        this.uno?.sendSerial(message.text);
        break;
      case 'analog':
        this.analog.set(message.channel, message.volts);
        this.uno?.setAnalog(message.channel, message.volts);
        break;
      case 'input':
        this.inputs.set(message.pin, message.level);
        this.uno?.setInput(message.pin, message.level);
        break;
    }
  }

  /** A new Uno from the loaded program, keeping what the outside parts are doing. */
  private fresh() {
    if (!this.flash) return;
    try {
      this.uno = this.create(this.flash, { registers: this.registers, rom: this.rom });
      this.uno.setPauseOn(this.pauseOn);
      this.uno.setLines(this.lines);
      this.uno.setBreakpoints(this.breakpoints);
    } catch (e) {
      this.post({ type: 'error', message: (e as Error).message });
      return;
    }
    for (const [ch, v] of this.analog) this.uno.setAnalog(ch, v);
    for (const [pin, level] of this.inputs) this.uno.setInput(pin, level);
    this.report();
  }

  private loop = () => {
    if (!this.running || !this.uno) return;
    const start = this.now();
    let tripped: string | null = null;
    try {
      if (this.speed === 'max') {
        while (!tripped && this.now() - start < MAX_SLICE_MS)
          tripped = this.uno.run(this.clockHz / 800);
      } else {
        const elapsed = Math.min(start - this.last, 100);
        let left = Math.max(1, Math.round((elapsed / 1000) * this.clockHz * this.speed));
        // A chip too fast to simulate in real time (the Pico's 125 MHz, when it isn't asleep)
        // runs slower than real time instead of holding the worker: at most one slice per frame.
        const chunk = Math.max(1, Math.round(this.clockHz / 2000));
        while (!tripped && left > 0 && this.now() - start < MAX_SLICE_MS) {
          const n = Math.min(left, chunk);
          tripped = this.uno.run(n);
          left -= n;
        }
      }
    } catch (e) {
      this.running = false;
      this.post({ type: 'error', message: (e as Error).message });
    }
    this.last = start;
    // "Pause on" caught its event: stop right there.
    if (tripped) this.running = false;
    this.report(tripped);
    if (this.running) this.timer = this.schedule(this.loop, FRAME_MS);
  };

  private report(pausedOn: string | null = null) {
    if (this.uno)
      this.post({ type: 'frame', frame: this.uno.frame(pausedOn), running: this.running });
  }

  stop() {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
  }
}

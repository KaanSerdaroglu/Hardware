import { loadDockTab } from './dock';
import { HexError, parseHex } from './hex';
import type { FromWorker, Speed, ToWorker } from './protocol';
import type { StopReport, Trace } from './trace';
import type { PinFrame, UnoFrame } from './constants';

/**
 * What is loaded: one of the demos, a .hex file the learner chose, or the learner's own sketch,
 * compiled in the browser (`basedOn` is the demo it started from, whose parts stay wired up).
 */
export type SimSource =
  | { kind: 'demo'; id: string }
  | { kind: 'file'; name: string }
  | {
      kind: 'sketch';
      source: string;
      basedOn: string | null;
      lines: [number, number][];
      /** The compiled program, for "Download .hex". */
      hex: string;
    };

export type SimStatus = {
  source: SimSource | null;
  loading: boolean;
  running: boolean;
  speed: Speed;
  timeMs: number;
  error: string | null;
  /** Everything the sketch sent over serial, trimmed to the last SERIAL_LIMIT characters. */
  serial: string;
  /** The event "pause on" is waiting for (a vector name), or null. */
  pauseOn: string | null;
  /** The event that last stopped the chip, and when. */
  pausedOn: { event: string; timeMs: number } | null;
  /** Pins shown in the logic analyser, by chip pin name ("PB5"). */
  watched: string[];
  /** True when the loaded program has a line map, so it can be stepped by line. */
  hasLines: boolean;
  /** The sketch line the chip last reached. */
  line: number | null;
  /** Lines the chip stops at when it reaches them. */
  breakpoints: number[];
  /** What happened between the last two stops (a line step, a breakpoint or "pause on"). */
  lastStop: (StopReport & { at: string }) | null;
  /** The tab shown in the strip under the board. */
  stripTab: StripTab;
  /** Lines sent to the sketch from the serial monitor so far. */
  serialSent: number;
  /** True while the Code tab shows the editor instead of the running program's source. */
  editing: boolean;
};

export type StripTab = 'serial' | 'code' | 'events' | 'analyser';

/** Most pins the logic analyser shows at once. */
export const MAX_WATCHED = 8;

const SERIAL_LIMIT = 20_000;

/** What differs between boards on the page's side: where programs go, and a boot ROM if any. */
export interface SessionBoard {
  id: 'uno' | 'pico';
  flashBytes: number;
  /** Address of the first byte of flash (0 on the Uno, 0x10000000 on the Pico). */
  flashBase: number;
  /** The boot ROM, fetched once, for boards that have one. */
  rom?: () => Promise<Uint8Array>;
}

export const UNO_SESSION: SessionBoard = { id: 'uno', flashBytes: 32 * 1024, flashBase: 0 };

type Listener = () => void;

/**
 * The page's side of the simulator. It owns the worker, keeps the latest frame, and offers two
 * kinds of subscription: `subscribe` for React (status changes: running, time, serial text) and
 * `onFrame` for the 3D scene, which reads every frame without re-rendering.
 */
export class SimSession {
  private worker: Worker | null = null;
  private status: SimStatus = {
    source: null,
    loading: false,
    running: false,
    speed: 1,
    timeMs: 0,
    error: null,
    serial: '',
    pauseOn: null,
    pausedOn: null,
    watched: [],
    hasLines: false,
    line: null,
    breakpoints: [],
    lastStop: null,
    stripTab: loadDockTab(),
    serialSent: 0,
    editing: false,
  };
  private listeners = new Set<Listener>();
  private frameListeners = new Set<(frame: UnoFrame) => void>();
  /** Latest frame; pins by chip pin name ("PB5"). */
  frame: UnoFrame | null = null;
  pins = new Map<string, PinFrame>();
  /** Resume when the learner returns to the lab. */
  private resumeOnReturn = false;
  /** Voltages on the analog inputs, by channel, as the parts tray set them. */
  readonly analog = new Map<number, number>();

  constructor(
    private readonly createWorker: () => Worker,
    /** The tracer, when the session knows the chip's registers. */
    readonly trace: Trace | null = null,
    readonly board: SessionBoard = UNO_SESSION,
  ) {}

  private rom: Uint8Array | null = null;
  private romSent = false;

  /** Fetches the board's boot ROM once, before its first program loads. */
  private async ensureRom() {
    if (this.board.rom && !this.rom) this.rom = await this.board.rom();
  }

  getStatus = () => this.status;

  subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  onFrame(fn: (frame: UnoFrame) => void) {
    this.frameListeners.add(fn);
    return () => {
      this.frameListeners.delete(fn);
    };
  }

  private set(patch: Partial<SimStatus>) {
    this.status = { ...this.status, ...patch };
    for (const fn of this.listeners) fn();
  }

  private send(message: ToWorker, transfer?: Transferable[]) {
    if (!this.worker) {
      this.worker = this.createWorker();
      this.worker.onmessage = (e: MessageEvent<FromWorker>) => this.receive(e.data);
    }
    this.worker.postMessage(message, transfer ?? []);
  }

  private receive(message: FromWorker) {
    if (message.type === 'error') {
      this.set({ error: message.message, running: false });
      return;
    }
    const { frame, running } = message;
    this.frame = frame;
    this.pins = new Map(frame.pins.map((p) => [p.name, p]));
    this.trace?.push(frame, running);
    for (const fn of this.frameListeners) fn(frame);
    if (frame.pausedOn) {
      const report = this.trace?.stopReport() ?? null;
      this.trace?.markStop();
      this.set({
        pausedOn: { event: frame.pausedOn, timeMs: frame.timeMs },
        // A line stop keeps "pause on" armed; an event stop has used it up.
        pauseOn: frame.pausedOn.startsWith('line:') ? this.status.pauseOn : null,
        lastStop: report ? { ...report, at: frame.pausedOn } : null,
      });
    }
    if (frame.line !== this.status.line) this.set({ line: frame.line });
    const serial = frame.serialOut
      ? (this.status.serial + frame.serialOut).slice(-SERIAL_LIMIT)
      : this.status.serial;
    this.set({ running, timeMs: frame.timeMs, serial });
  }

  /** Loads a program and starts it. */
  private start(
    source: SimSource,
    hexText: string,
    watched: string[] = [],
    lines: [number, number][] = [],
    autorun = true,
  ) {
    let flash: Uint8Array;
    try {
      flash = parseHex(hexText, this.board.flashBytes, this.board.flashBase);
    } catch (e) {
      const message =
        e instanceof HexError ? `That file is not a valid program: ${e.message}` : String(e);
      this.set({ loading: false, error: message });
      return;
    }
    this.frame = null;
    this.pins = new Map();
    this.trace?.reset();
    this.analog.clear();
    this.set({
      source,
      loading: false,
      error: null,
      serial: '',
      timeMs: 0,
      pausedOn: null,
      watched: watched.slice(0, MAX_WATCHED),
      hasLines: lines.length > 0,
      line: null,
      breakpoints: [],
      lastStop: null,
      editing: false,
    });
    // The ROM goes with the first program; the worker keeps it for later ones.
    const rom = this.rom && !this.romSent ? this.rom.slice() : undefined;
    this.romSent ||= !!rom;
    this.send(
      { type: 'load', flash, registers: this.trace?.traced, rom },
      rom ? [flash.buffer, rom.buffer] : [flash.buffer],
    );
    this.send({ type: 'lines', rows: lines });
    this.send({ type: 'breakpoints', lines: [] });
    if (this.status.pauseOn) this.send({ type: 'pauseOn', events: [this.status.pauseOn] });
    this.send({ type: 'speed', speed: this.status.speed });
    if (autorun) this.send({ type: 'run' });
  }

  /**
   * Loads a demo; `watched` are the pins its logic analyser starts with, `analog` the starting
   * voltages of its analog parts (a potentiometer starts in the middle).
   */
  async loadDemo(
    id: string,
    url: string,
    watched: string[] = [],
    analog: [number, number][] = [],
    lines: [number, number][] = [],
    /** False loads the demo stopped at its first instruction (tours start it themselves). */
    autorun = true,
  ) {
    this.set({ loading: true, error: null });
    try {
      await this.ensureRom();
      const res = await fetch(url);
      if (!res.ok) throw new Error(`could not load ${url} (${res.status})`);
      this.start({ kind: 'demo', id }, await res.text(), watched, lines, autorun);
      for (const [channel, volts] of analog) this.setAnalog(channel, volts);
    } catch (e) {
      this.set({ loading: false, error: (e as Error).message });
    }
  }

  /**
   * Loads the learner's sketch, compiled in the browser. The logic analyser keeps its pins and
   * the parts of the demo it started from keep their settings.
   */
  loadCompiled(
    source: string,
    hex: string,
    lines: [number, number][],
    basedOn: string | null,
    analog: [number, number][] = [],
  ) {
    const kept = new Map(this.analog);
    this.start({ kind: 'sketch', source, basedOn, lines, hex }, hex, this.status.watched, lines);
    for (const [channel, volts] of kept.size ? kept : new Map(analog))
      this.setAnalog(channel, volts);
  }

  async loadFile(file: File) {
    this.set({ loading: true, error: null });
    try {
      await this.ensureRom();
    } catch (e) {
      this.set({ loading: false, error: (e as Error).message });
      return;
    }
    this.start({ kind: 'file', name: file.name }, await file.text());
  }

  run = () => {
    if (!this.status.source) return;
    this.set({ pausedOn: null });
    this.send({ type: 'run' });
  };
  pause = () => this.send({ type: 'pause' });
  reset = () => {
    if (!this.status.source) return;
    this.trace?.reset();
    this.set({ serial: '', pausedOn: null, line: null, lastStop: null });
    this.send({ type: 'reset' });
  };
  /** Runs until the sketch reaches its next line. */
  stepLine = () => {
    if (!this.status.hasLines) return;
    this.set({ pausedOn: null });
    this.send({ type: 'stepLine' });
  };
  /** Sets or clears a breakpoint on a sketch line. */
  toggleBreakpoint = (line: number) => {
    const has = this.status.breakpoints.includes(line);
    const breakpoints = has
      ? this.status.breakpoints.filter((l) => l !== line)
      : [...this.status.breakpoints, line].sort((a, b) => a - b);
    this.set({ breakpoints });
    this.send({ type: 'breakpoints', lines: breakpoints });
  };
  /** Stops the chip at the next `event` (a vector name); null disarms. */
  setPauseOn = (event: string | null) => {
    this.set({ pauseOn: event });
    if (this.worker) this.send({ type: 'pauseOn', events: event ? [event] : [] });
  };
  /** Adds a pin to the logic analyser (up to MAX_WATCHED). */
  watch = (pin: string) => {
    const { watched } = this.status;
    if (watched.includes(pin) || watched.length >= MAX_WATCHED) return;
    this.set({ watched: [...watched, pin] });
  };
  unwatch = (pin: string) => this.set({ watched: this.status.watched.filter((p) => p !== pin) });
  step = (unit: 'instruction' | 'ms') => this.send({ type: 'step', unit });
  setSpeed = (speed: Speed) => {
    this.set({ speed });
    if (this.worker) this.send({ type: 'speed', speed });
  };
  sendSerial = (text: string) => {
    this.set({ serialSent: this.status.serialSent + 1 });
    this.send({ type: 'serial', text });
  };
  setStripTab = (stripTab: StripTab) => this.set({ stripTab });
  /** Shows the editor in the Code tab (true) or the running program's source (false). */
  setEditing = (editing: boolean) =>
    this.set({ editing, ...(editing ? { stripTab: 'code' } : {}) });
  /** Runs until the sketch next reaches `line`. */
  runToLine = (line: number) => {
    if (!this.status.hasLines) return;
    this.set({ pausedOn: null });
    this.send({ type: 'runToLine', line });
  };
  /** Replaces the logic analyser's pins. */
  setWatched = (pins: string[]) => this.set({ watched: pins.slice(0, MAX_WATCHED) });
  setAnalog = (channel: number, volts: number) => {
    this.analog.set(channel, volts);
    this.send({ type: 'analog', channel, volts });
  };
  setInput = (pin: string, level: boolean | undefined) => this.send({ type: 'input', pin, level });

  /** Leaving the lab pauses the chip; coming back resumes it if it was running. */
  leaveLab() {
    if (!this.status.running) return;
    this.resumeOnReturn = true;
    this.pause();
  }
  enterLab() {
    if (this.resumeOnReturn) this.run();
    this.resumeOnReturn = false;
  }
}

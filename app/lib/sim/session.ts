import { HexError, parseHex } from './hex';
import type { FromWorker, Speed, ToWorker } from './protocol';
import type { PinFrame, UnoFrame } from './uno';

/** What is loaded: one of the demos, or a .hex file the learner chose. */
export type SimSource = { kind: 'demo'; id: string } | { kind: 'file'; name: string };

export type SimStatus = {
  source: SimSource | null;
  loading: boolean;
  running: boolean;
  speed: Speed;
  timeMs: number;
  error: string | null;
  /** Everything the sketch sent over serial, trimmed to the last SERIAL_LIMIT characters. */
  serial: string;
};

const SERIAL_LIMIT = 20_000;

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
  };
  private listeners = new Set<Listener>();
  private frameListeners = new Set<(frame: UnoFrame) => void>();
  /** Latest frame; pins by chip pin name ("PB5"). */
  frame: UnoFrame | null = null;
  pins = new Map<string, PinFrame>();
  /** Resume when the learner returns to the lab. */
  private resumeOnReturn = false;

  constructor(private readonly createWorker: () => Worker) {}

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
    for (const fn of this.frameListeners) fn(frame);
    const serial = frame.serialOut
      ? (this.status.serial + frame.serialOut).slice(-SERIAL_LIMIT)
      : this.status.serial;
    this.set({ running, timeMs: frame.timeMs, serial });
  }

  /** Loads a program and starts it. */
  private start(source: SimSource, hexText: string) {
    let flash: Uint8Array;
    try {
      flash = parseHex(hexText);
    } catch (e) {
      const message =
        e instanceof HexError ? `That file is not a valid program: ${e.message}` : String(e);
      this.set({ loading: false, error: message });
      return;
    }
    this.frame = null;
    this.pins = new Map();
    this.set({ source, loading: false, error: null, serial: '', timeMs: 0 });
    this.send({ type: 'load', flash }, [flash.buffer]);
    this.send({ type: 'speed', speed: this.status.speed });
    this.send({ type: 'run' });
  }

  async loadDemo(id: string, url: string) {
    this.set({ loading: true, error: null });
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`could not load ${url} (${res.status})`);
      this.start({ kind: 'demo', id }, await res.text());
    } catch (e) {
      this.set({ loading: false, error: (e as Error).message });
    }
  }

  async loadFile(file: File) {
    this.set({ loading: true, error: null });
    this.start({ kind: 'file', name: file.name }, await file.text());
  }

  run = () => this.status.source && this.send({ type: 'run' });
  pause = () => this.send({ type: 'pause' });
  reset = () => {
    if (!this.status.source) return;
    this.set({ serial: '' });
    this.send({ type: 'reset' });
  };
  step = (unit: 'instruction' | 'ms') => this.send({ type: 'step', unit });
  setSpeed = (speed: Speed) => {
    this.set({ speed });
    if (this.worker) this.send({ type: 'speed', speed });
  };
  sendSerial = (text: string) => this.send({ type: 'serial', text });
  setAnalog = (channel: number, volts: number) => this.send({ type: 'analog', channel, volts });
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

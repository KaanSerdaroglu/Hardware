import type { FromWorker, Speed, ToWorker } from './protocol';
import { CLOCK_HZ, Uno } from './uno';

/** About one screen frame at 30 frames a second. */
const FRAME_MS = 33;
/** With speed "max", how long each slice may keep the worker busy. */
const MAX_SLICE_MS = 25;

/**
 * Runs an Uno against the wall clock and reports a frame after each slice. It is separate from
 * the worker wrapper so tests can drive it with a fake clock and timer.
 */
export class Engine {
  private uno: Uno | null = null;
  private flash: Uint8Array | null = null;
  private running = false;
  private speed: Speed = 1;
  private last = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private analog = new Map<number, number>();
  private inputs = new Map<string, boolean | undefined>();

  constructor(
    private readonly post: (message: FromWorker) => void,
    private readonly now: () => number = () => performance.now(),
    private readonly schedule: (fn: () => void, ms: number) => ReturnType<typeof setTimeout> = (
      fn,
      ms,
    ) => setTimeout(fn, ms),
  ) {}

  handle(message: ToWorker) {
    switch (message.type) {
      case 'load':
        this.flash = message.flash;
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
        else this.uno.run(CLOCK_HZ / 1000);
        this.report();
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
      this.uno = new Uno(this.flash);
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
    try {
      if (this.speed === 'max') {
        while (this.now() - start < MAX_SLICE_MS) this.uno.run(20_000);
      } else {
        const elapsed = Math.min(start - this.last, 100);
        this.uno.run(Math.max(1, Math.round((elapsed / 1000) * CLOCK_HZ * this.speed)));
      }
    } catch (e) {
      this.running = false;
      this.post({ type: 'error', message: (e as Error).message });
    }
    this.last = start;
    this.report();
    if (this.running) this.timer = this.schedule(this.loop, FRAME_MS);
  };

  private report() {
    if (this.uno) this.post({ type: 'frame', frame: this.uno.frame(), running: this.running });
  }

  stop() {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
  }
}

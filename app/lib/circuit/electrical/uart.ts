import type { CPU } from 'avr8js';
type AVRInterruptConfig = Parameters<CPU['setInterruptFlag']>[0];
import { usart0Config } from 'avr8js';
import type { Uno } from '../../sim/uno';

/**
 * Phase 6 wired UART. Bytes never pass between the terminal and avr8js directly: transmitters
 * schedule line levels at simulated cycles, the electrical network solves them, and receivers
 * sample the solved net levels at bit timing. See docs/circuit-phase6.md.
 */
export const CLOCK_HZ = 16_000_000;
export type Parity = 'none' | 'even' | 'odd';
export type UartFormat = {
  dataBits: 5 | 6 | 7 | 8;
  parity: Parity;
  stopBits: 1 | 2;
  /** Cycles per bit; fractional for the terminal's nominal rates. */
  bitCycles: number;
  /** Receiver samples per bit (16 normal speed, 8 double speed). */
  samples: 8 | 16;
};
/** The virtual terminal's fixed frame: 8 data bits, no parity, one stop bit. */
export const terminalFormat = (baud: number): UartFormat => ({
  dataBits: 8,
  parity: 'none',
  stopBits: 1,
  bitCycles: CLOCK_HZ / baud,
  samples: 16,
});
export const baudOf = (f: UartFormat) => CLOCK_HZ / f.bitCycles;
export const formatName = (f: UartFormat) =>
  `${Math.round(baudOf(f))} baud ${f.dataBits}${f.parity === 'none' ? 'N' : f.parity === 'even' ? 'E' : 'O'}${f.stopBits}`;

export function parityBit(value: number, f: UartFormat) {
  let ones = 0;
  for (let bit = 0; bit < f.dataBits; bit++) if (value & (1 << bit)) ones++;
  return f.parity === 'even' ? ones % 2 === 1 : ones % 2 === 0;
}
/** Line levels of one frame: start, data (LSB first), optional parity, stop bit(s). */
export function frameLevels(value: number, f: UartFormat): boolean[] {
  const levels = [false];
  for (let bit = 0; bit < f.dataBits; bit++) levels.push(!!(value & (1 << bit)));
  if (f.parity !== 'none') levels.push(parityBit(value, f));
  for (let i = 0; i < f.stopBits; i++) levels.push(true);
  return levels;
}

/**
 * Ordered actions at absolute CPU cycles, behind a single avr8js clock event. avr8js fires one
 * clock event per instruction; draining every due action here keeps UART timing independent of
 * how many other peripheral events are pending.
 */
export class CycleQueue {
  private items: { at: number; seq: number; run: () => void }[] = [];
  private seq = 0;
  private armed: number | null = null;
  constructor(private readonly cpu: CPU) {}
  at(cycle: number, run: () => void) {
    const item = { at: Math.max(cycle, 0), seq: this.seq++, run };
    let i = this.items.length;
    while (i > 0 && this.items[i - 1]!.at > item.at) i--;
    this.items.splice(i, 0, item);
    this.arm();
  }
  get size() {
    return this.items.length;
  }
  private readonly fire = () => {
    // This clock-event entry is being consumed; never clear it from inside its own callback.
    this.armed = null;
    while (this.items[0] && this.items[0].at <= this.cpu.cycles) this.items.shift()!.run();
    this.arm();
  };
  private arm() {
    const next = this.items[0];
    if (!next) return;
    if (this.armed !== null && this.armed <= next.at) return;
    if (this.armed !== null) this.cpu.clearClockEvent(this.fire);
    const delay = Math.max(1, next.at - this.cpu.cycles);
    this.cpu.addClockEvent(this.fire, delay);
    this.armed = this.cpu.cycles + delay;
  }
}

export type Received = {
  value: number;
  frameError: boolean;
  parityError: boolean;
  start: number;
  end: number;
};
type ReceiverSink = {
  complete(frame: Received): void;
  /** A sample needed for a decision had no determinate level. The frame is abandoned. */
  unknown(cycle: number, bit: string): void;
};

/**
 * Asynchronous receiver following the ATmega328P's clock recovery: a high-to-low transition
 * starts a frame; each bit is decided by the majority of three samples at its centre
 * (samples 8, 9, 10 of 16, or 4, 5, 6 of 8 in double speed). A start bit whose majority is high
 * is rejected as a spike. Only the first stop bit is sampled. Datasheet DS40002061B pp. 193–194.
 */
export class LineReceiver {
  private last: boolean | null = null;
  private history: { cycle: number; level: boolean | null }[] = [];
  private token = 0;
  busy = false;
  constructor(
    private readonly queue: CycleQueue,
    private readonly level: () => boolean | null,
    private readonly format: () => UartFormat | null,
    private readonly sink: ReceiverSink,
  ) {}
  /** Call after every electrical solve, at the current simulated cycle. */
  observe(cycle: number) {
    const level = this.level();
    if (level === this.last) return;
    const previous = this.last;
    this.last = level;
    if (this.busy) this.history.push({ cycle, level });
    else if (previous === true && level === false) this.begin(cycle);
  }
  abort() {
    this.token++;
    this.busy = false;
    this.history = [];
  }
  private levelAt(cycle: number) {
    let level: boolean | null = null;
    for (const h of this.history) {
      if (h.cycle > cycle) break;
      level = h.level;
    }
    return level;
  }
  private begin(start: number) {
    const f = this.format();
    if (!f) return;
    const token = ++this.token;
    this.busy = true;
    this.history = [{ cycle: start, level: false }];
    const bits = 1 + f.dataBits + (f.parity === 'none' ? 0 : 1) + 1;
    const step = f.bitCycles / f.samples;
    let value = 0;
    let ones = 0;
    let parityError = false;
    const names = [
      'start',
      ...Array.from({ length: f.dataBits }, (_, i) => `D${i}`),
      ...(f.parity === 'none' ? [] : ['parity']),
      'stop',
    ];
    const decide = (index: number) => {
      if (token !== this.token) return;
      const centre = start + (index + 0.5) * f.bitCycles;
      const votes = [centre - step, centre, centre + step].map((t) => this.levelAt(Math.round(t)));
      const at = Math.round(centre + step);
      if (votes.some((v) => v === null)) {
        this.abort();
        this.sink.unknown(at, names[index]!);
        return;
      }
      const high = votes.filter(Boolean).length >= 2;
      if (index === 0) {
        if (high) return this.abort(); // spike, not a start bit
      } else if (index <= f.dataBits) {
        if (high) {
          value |= 1 << (index - 1);
          ones++;
        }
      } else if (index === bits - 2 && f.parity !== 'none') {
        const odd = (ones + (high ? 1 : 0)) % 2 === 1;
        parityError = f.parity === 'even' ? odd : !odd;
      }
      if (index < bits - 1) {
        this.queue.at(Math.round(start + (index + 1.5) * f.bitCycles + step), () =>
          decide(index + 1),
        );
        return;
      }
      this.busy = false;
      this.history = [];
      this.sink.complete({ value, frameError: !high, parityError, start, end: at });
      // A valid stop bit counts as the high side of the next start transition (p. 193).
      if (high && !this.busy && this.level() === false) {
        this.last = false;
        this.begin(at);
      } else this.last = this.level();
    };
    this.queue.at(Math.round(start + 0.5 * f.bitCycles + step), () => decide(0));
  }
}

/** Generates line levels for queued characters at simulated time. */
export class LineTransmitter {
  level = true;
  busy = false;
  private queued: number[] = [];
  private token = 0;
  private nextStart = 0;
  constructor(
    private readonly queue: CycleQueue,
    private readonly cpu: CPU,
    private readonly format: () => UartFormat,
    private readonly changed: () => void,
    private readonly started: (value: number, f: UartFormat) => void = () => undefined,
  ) {}
  get pending() {
    return this.queued.length;
  }
  /** Queues characters; returns how many were accepted. */
  send(values: number[], capacity: number) {
    const room = Math.max(0, capacity - this.queued.length);
    const accepted = values.slice(0, room);
    this.queued.push(...accepted);
    if (!this.busy) {
      this.nextStart = this.cpu.cycles;
      this.startNext();
    }
    return accepted.length;
  }
  abort() {
    this.token++;
    this.queued = [];
    this.busy = false;
    if (!this.level) {
      this.level = true;
      this.changed();
    }
  }
  private set(level: boolean) {
    if (level === this.level) return;
    this.level = level;
    this.changed();
  }
  private startNext() {
    const value = this.queued.shift();
    if (value === undefined) {
      this.busy = false;
      return;
    }
    const token = this.token;
    const f = this.format();
    const levels = frameLevels(value, f);
    const start = this.nextStart;
    this.busy = true;
    this.started(value, f);
    this.set(levels[0]!);
    for (let i = 1; i < levels.length; i++)
      this.queue.at(Math.round(start + i * f.bitCycles), () => {
        if (token === this.token) this.set(levels[i]!);
      });
    this.nextStart = start + levels.length * f.bitCycles;
    this.queue.at(Math.round(this.nextStart), () => {
      if (token === this.token) this.startNext();
    });
  }
}

const UCSRA_RXC = 0x80,
  UCSRA_UDRE = 0x20,
  UCSRA_FE = 0x10,
  UCSRA_DOR = 0x08,
  UCSRA_UPE = 0x04,
  UCSRB_RXEN = 0x10,
  UCSRB_TXEN = 0x08;
export type McuUartEvent =
  | { kind: 'transmit'; value: number; format: UartFormat }
  | { kind: 'receive'; frame: Received; stored: boolean }
  | { kind: 'overrun'; frame: Received }
  | { kind: 'tx-disabled'; value: number }
  | { kind: 'tx-ignored'; value: number }
  | { kind: 'rx-unknown'; cycle: number; bit: string };

/** Why the current USART configuration is outside the supported envelope, or null. */
export function unsupportedUartMode(data: Uint8Array): string | null {
  const b = data[usart0Config.UCSRB]!,
    c = data[usart0Config.UCSRC]!,
    a = data[usart0Config.UCSRA]!;
  if (!(b & (UCSRB_RXEN | UCSRB_TXEN))) return null;
  if (c & 0xc0) return 'synchronous or master-SPI USART mode (UMSEL0)';
  if ((c & 0x30) === 0x10) return 'reserved parity setting (UPM0 = 01)';
  if (b & 0x04) return '9-bit or reserved character size (UCSZ02)';
  if (a & 0x01) return 'multi-processor communication mode (MPCM0)';
  return null;
}
/** The USART0 frame format, read from its registers. */
export function mcuFormat(data: Uint8Array): UartFormat {
  const c = data[usart0Config.UCSRC]!,
    a = data[usart0Config.UCSRA]!;
  const ubrr = ((data[usart0Config.UBRRH]! & 0x0f) << 8) | data[usart0Config.UBRRL]!;
  const double = !!(a & 0x02);
  return {
    dataBits: (5 + ((c >> 1) & 3)) as UartFormat['dataBits'],
    parity: (c & 0x30) === 0x20 ? 'even' : (c & 0x30) === 0x30 ? 'odd' : 'none',
    stopBits: c & 0x08 ? 2 : 1,
    bitCycles: (ubrr + 1) * (double ? 8 : 16),
    samples: double ? 8 : 16,
  };
}

/**
 * Exclusive owner of the Uno's USART0 in the circuit workspace. It replaces avr8js's byte
 * callbacks, data-register read and status read so that only sampled line levels reach the
 * firmware: a two-character receive FIFO plus shift register, with FE0 and UPE0 of the character at
 * the head of the FIFO and DOR0 visible in UCSR0A (DS40002061B pp. 200–201).
 */
export class McuUart {
  readonly tx: LineTransmitter;
  readonly rx: LineReceiver;
  private fifo: Received[] = [];
  private waiting: Received | null = null;
  private overrun = false;
  private readonly rxc: AVRInterruptConfig;
  constructor(
    private readonly uno: Uno,
    readonly queue: CycleQueue,
    rxLevel: () => boolean | null,
    changed: () => void,
    private readonly report: (event: McuUartEvent) => void,
  ) {
    const cpu = uno.cpu,
      usart = uno.usart,
      cfg = usart0Config;
    this.rxc = (usart as unknown as { RXC: AVRInterruptConfig }).RXC;
    this.tx = new LineTransmitter(
      queue,
      cpu,
      () => mcuFormat(cpu.data),
      changed,
      (value, format) => report({ kind: 'transmit', value, format }),
    );
    this.rx = new LineReceiver(
      queue,
      () => (this.rxEnabled ? rxLevel() : null),
      () => (this.rxEnabled ? mcuFormat(cpu.data) : null),
      {
        complete: (frame) => this.store(frame),
        unknown: (cycle, bit) => report({ kind: 'rx-unknown', cycle, bit }),
      },
    );
    // Remove every direct path: the explorer's serial callbacks are never used here.
    usart.onLineTransmit = null;
    usart.onRxComplete = null;
    usart.onByteTransmit = (value) => {
      if (!usart.txEnable) return report({ kind: 'tx-disabled', value });
      // The shift register is busy and one character already waits: the write is ignored,
      // as for a write while UDRE0 is 0 on the real transmitter.
      if (this.tx.busy && this.tx.pending >= 1) return report({ kind: 'tx-ignored', value });
      this.tx.send([value & 0xff], 1);
    };
    usart.onConfigurationChange = () => {
      if (!usart.rxEnable) this.flush();
      changed();
    };
    cpu.readHooks[cfg.UDR] = () => {
      const head = this.fifo.shift();
      this.overrun = false;
      if (this.waiting) {
        this.fifo.push(this.waiting);
        this.waiting = null;
      }
      if (this.fifo.length) cpu.setInterruptFlag(this.rxc);
      else cpu.clearInterrupt(this.rxc);
      return head ? head.value : 0;
    };
    cpu.readHooks[cfg.UCSRA] = () => {
      const head = this.fifo[0];
      let flags = 0;
      if (head?.frameError) flags |= UCSRA_FE;
      if (head && this.overrun) flags |= UCSRA_DOR;
      if (head?.parityError) flags |= UCSRA_UPE;
      return (cpu.data[cfg.UCSRA]! & ~(UCSRA_FE | UCSRA_DOR | UCSRA_UPE)) | flags;
    };
    // avr8js's UCSR0A write stores only U2X0/MPCM0, which also erases RXC0 and UDRE0. Both are
    // read-only status bits on the real chip, so keep them.
    const write = cpu.writeHooks[cfg.UCSRA]!;
    cpu.writeHooks[cfg.UCSRA] = (value, old, address, mask) => {
      const handled = write(value, old, address, mask);
      cpu.data[cfg.UCSRA] = cpu.data[cfg.UCSRA]! | (old & (UCSRA_RXC | UCSRA_UDRE));
      return handled;
    };
  }
  get rxEnabled() {
    return this.uno.usart.rxEnable;
  }
  get txEnabled() {
    return this.uno.usart.txEnable;
  }
  /** TXD is driven by the USART while enabled, and until a pending frame completes. */
  get ownsTx() {
    return this.txEnabled || this.tx.busy;
  }
  get format() {
    return mcuFormat(this.uno.cpu.data);
  }
  get buffered() {
    return this.fifo.length + (this.waiting ? 1 : 0);
  }
  private flush() {
    this.rx.abort();
    this.fifo = [];
    this.waiting = null;
    this.overrun = false;
    this.uno.cpu.clearInterrupt(this.rxc);
  }
  private store(frame: Received) {
    if (this.fifo.length < 2) {
      this.fifo.push(frame);
      this.uno.cpu.setInterruptFlag(this.rxc);
      this.report({ kind: 'receive', frame, stored: true });
    } else if (!this.waiting) {
      this.waiting = frame;
      this.report({ kind: 'receive', frame, stored: true });
    } else {
      // Buffer full and a character waits in the shift register: this one is lost. DOR0 then
      // reads as 1 until the next UDR0 read (a documented simplification of its FIFO position).
      this.overrun = true;
      this.report({ kind: 'overrun', frame });
    }
  }
}

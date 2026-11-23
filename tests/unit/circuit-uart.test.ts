import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CircuitRunner } from '../../app/lib/circuit/electrical/runner';
import { newProject, validateProject } from '../../app/lib/circuit/project';
import { electricalExample } from '../../app/lib/circuit/electrical/examples';
import { makeComponent } from '../../app/lib/circuit/catalog';
import { parseHex } from '../../app/lib/sim/hex';
import type { CircuitProject } from '../../app/schemas/circuit';

const hello = () => parseHex(readFileSync('public/sketches/serial-hello.hex', 'utf8'));
function connect(p: CircuitProject, from: string, to: string) {
  const [a, b] = from.split('/'),
    [c, d] = to.split('/');
  p.wires.push({
    id: `w${p.wires.length}`,
    from: { component: a!, terminal: b! },
    to: { component: c!, terminal: d! },
    color: '#777777',
    bends: [],
  });
}
/** Terminal TX → D0, RX ← D1, GND → GND unless overridden. */
function linked(
  options: { tx?: string | null; rx?: string | null; gnd?: string | null; baud?: number } = {},
) {
  const p = newProject();
  const t = makeComponent('uart', 'term');
  if (t.kind === 'uart' && options.baud) t.parameters.baud = options.baud as 9600;
  p.components.push(t);
  const { tx = 'IOL.1', rx = 'IOL.2', gnd = 'POWER.6' } = options;
  if (tx) connect(p, 'term/TX', `uno-1/${tx}`);
  if (rx) connect(p, 'term/RX', `uno-1/${rx}`);
  if (gnd) connect(p, 'term/GND', `uno-1/${gnd}`);
  return p;
}
function start(p: CircuitProject, image = hello()) {
  const r = new CircuitRunner(p);
  r.configure(p, 1, 1, true, image);
  return r;
}
function advance(r: CircuitRunner, cycles: number, chunk = Infinity) {
  const end = r.cycle + cycles;
  while (r.cycle < end) {
    const stop = Math.min(end, r.cycle + chunk);
    while (r.cycle < stop) if (!r.step()) return false;
  }
  return true;
}
const text = (r: CircuitRunner, dir = 'rx') =>
  r
    .snapshot()
    .uart.terminals.term!.transcript.filter((e) => e.dir === dir)
    .map((e) => e.text)
    .join('');
const active = (r: CircuitRunner) => r.events.filter((e) => !e.resolved);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

describe('Phase 6 wired UART with real Arduino firmware', () => {
  it('receives the greeting and echoes a typed line through the wires', () => {
    const r = start(linked());
    expect(advance(r, 1_400_000)).toBe(true);
    expect(text(r)).toBe('Hello from the ATmega328P!\nType something and press Enter.\n');
    r.uartSend('term', ascii('hi\n'));
    expect(advance(r, 600_000)).toBe(true);
    expect(text(r)).toContain('You sent: hi\n');
    expect(text(r, 'tx')).toBe('hi\n');
    expect(active(r).filter((e) => e.code.startsWith('uart'))).toEqual([]);
  });
});

const ldi = (d: number, k: number) => 0xe000 | ((k & 0xf0) << 4) | ((d - 16) << 4) | (k & 0x0f);
const sts = (address: number, r = 16) => [0x9200 | (r << 4), address];
/** Writes registers, then idles: `regs` is a list of [address, value]. */
function program(regs: [number, number][], tail: number[] = [0xcfff]) {
  const words = [...regs.flatMap(([a, v]) => [ldi(16, v), ...sts(a)]), ...tail];
  const f = new Uint8Array(32768);
  words.forEach((w, i) => {
    f[i * 2] = w & 255;
    f[i * 2 + 1] = w >> 8;
  });
  return f;
}
const UBRR0L = 0xc4,
  UCSR0A = 0xc0,
  UCSR0B = 0xc1,
  UCSR0C = 0xc2,
  UDR0 = 0xc6;

describe('Phase 6 UART wiring faults and no bypass', () => {
  it('never reaches the explorer serial path; missing wires deliver nothing', () => {
    const r = start(linked({ rx: null }));
    advance(r, 1_400_000);
    expect(text(r)).toBe('');
    expect(r.uno!.frame().serialOut).toBe('');
    const unrouted = active(r).find((e) => e.code === 'uart-mcu-unrouted')!;
    expect(unrouted.severity).toBe('warning');
    expect(unrouted.observation).toMatch(/transmitted \d+ characters on D1/);

    const deaf = start(linked({ tx: null }));
    advance(deaf, 1_400_000);
    deaf.uartSend('term', ascii('hi\n'));
    advance(deaf, 600_000);
    expect(text(deaf)).not.toContain('You sent');
    expect(active(deaf).some((e) => e.code === 'uart-terminal-unrouted')).toBe(true);
  });
  it('stops on TX-to-TX contention and explains the crossed wiring', () => {
    const r = start(linked({ tx: 'IOL.2', rx: 'IOL.1' }));
    expect(active(r).filter((e) => e.code === 'uart-crossed')).toHaveLength(2);
    expect(advance(r, 1_400_000)).toBe(false);
    const conflict = active(r).find((e) => e.code === 'driver-conflict')!;
    expect(conflict.severity).toBe('error');
    expect(conflict.observation).toContain('UART terminal TX (high)');
    expect(conflict.observation).toContain('Uno PD1 (low)');
    expect(conflict.affected).toContain('term');
    expect(r.running).toBe(false);
  });
  it('treats an ungrounded terminal TX as unknown and stops the enabled receiver', () => {
    const r = start(linked({ gnd: null }));
    expect(active(r).some((e) => e.code === 'uart-ground')).toBe(true);
    expect(r.reading.pins.PD0).toBeNull();
    expect(advance(r, 1_400_000)).toBe(false);
    const stop = active(r).find((e) => e.code === 'uart-rx-unknown')!;
    expect(stop.severity).toBe('error');
    expect(stop.observation).toContain('D0 (RXD) has no determinate level');
    expect(text(r)).toBe('');
  });
  it('reports a baud mismatch and decodes what the samples actually show', () => {
    const r = start(linked({ baud: 19200 }));
    advance(r, 1_400_000);
    const mismatch = active(r).find((e) => e.code === 'uart-config-mismatch')!;
    expect(mismatch.observation).toContain('19200 baud 8N1');
    expect(mismatch.observation).toContain('9615 baud 8N1');
    expect(active(r).some((e) => e.code === 'uart-terminal-framing')).toBe(true);
    expect(text(r)).not.toContain('Hello');
    expect(text(r)).toContain('framing error');
  });
  it('models the idle USB-serial chip on D0 through RN4 (1 kΩ)', () => {
    const p = newProject();
    const r = start(p, program([]));
    expect(r.reading.pins.PD0).toBeCloseTo(5, 9);
    expect(r.reading.amps['usb-serial:d0']).toBeCloseTo(0, 12);
    // D0 driven low by the sketch: the 16U2's idle-high TXD sources 5 mA through RN4.
    const low = start(p, program([[0x2a, 0x01]]));
    advance(low, 20);
    expect(low.reading.pins.PD0).toBeCloseTo((5 * 25) / 1025, 6);
    expect(low.reading.amps['usb-serial:d0']).toBeCloseTo(5 / 1025, 9);
  });
  it('produces identical traffic for any step chunking', () => {
    const results = [1, 37, 5000, Infinity].map((chunk) => {
      const r = start(linked());
      advance(r, 900_000, chunk);
      r.uartSend('term', ascii('abc\n'));
      advance(r, 900_000, chunk);
      const snap = r.snapshot();
      return [snap.cycle, JSON.stringify(snap.uart.terminals), r.trace.length];
    });
    for (const result of results.slice(1)) expect(result).toEqual(results[0]);
  });
  it('queues text in simulated time and refuses more than 256 waiting bytes', () => {
    const r = start(linked(), program([]));
    r.uartSend(
      'term',
      Array.from({ length: 300 }, () => 0x41),
    );
    expect(r.snapshot().uart.terminals.term!.queued).toBe(255); // one is already on the line
    expect(active(r).some((e) => e.code === 'uart-queue-full')).toBe(true);
    expect(text(r, 'note')).toContain('44 byte(s) not queued');
    const none = new CircuitRunner(linked());
    none.uartSend('term', [0x41]);
    expect(none.snapshot().uart.terminals.term!.transcript[0]!.text).toContain('no program');
  });
  it('keeps the transcript across Reset with a divider and clears traffic evidence', () => {
    const p = linked({ rx: null });
    const r = start(p);
    r.uartSend('term', ascii('x'));
    advance(r, 1_400_000);
    expect(active(r).some((e) => e.code === 'uart-mcu-unrouted')).toBe(true);
    r.configure(p, 2, 2, true, hello());
    expect(text(r, 'note')).toContain('simulation reset');
    expect(active(r).some((e) => e.code === 'uart-mcu-unrouted')).toBe(false);
  });
});

describe('Phase 6 USART receiver flags seen by firmware', () => {
  const rx = (extra: [number, number][] = [], baud = 9600) => {
    const r = start(linked({ baud }), program([[UBRR0L, 103], ...extra, [UCSR0B, 0x10]]));
    advance(r, 50);
    return r;
  };
  const read = (r: CircuitRunner, address: number) => r.uno!.cpu.readData(address);
  it('stores a clean frame with RXC0 and no error flags', () => {
    const r = rx();
    r.uartSend('term', [0xa5]);
    advance(r, 20_000);
    expect(read(r, UCSR0A) & 0x9c).toBe(0x80);
    expect(read(r, UDR0)).toBe(0xa5);
    expect(read(r, UCSR0A) & 0x80).toBe(0);
  });
  it('sets FE0 when the stop bit samples low (rate mismatch)', () => {
    const r = rx([[UBRR0L, 51]]); // the Uno at 19231 baud, terminal at 9600
    r.uartSend('term', [0x00]);
    advance(r, 20_000);
    expect(read(r, UCSR0A) & 0x10).toBe(0x10);
    expect(active(r).some((e) => e.code === 'uart-mcu-frame-error')).toBe(true);
  });
  it('sets UPE0 from the parity bit (8E1 firmware, 8N1 terminal)', () => {
    const r = rx([[UCSR0C, 0x26]]);
    r.uartSend('term', [0x01]); // one 1-bit: even parity expects 1, the terminal's stop bit is 1
    advance(r, 20_000);
    expect(read(r, UCSR0A) & 0x04).toBe(0);
    read(r, UDR0);
    r.uartSend('term', [0x03]); // two 1-bits: even parity expects 0, line is high
    advance(r, 20_000);
    expect(read(r, UCSR0A) & 0x04).toBe(0x04);
    expect(active(r).some((e) => e.code === 'uart-config-mismatch')).toBe(true);
  });
  it('holds two characters plus the shift register, then sets DOR0 and loses the next', () => {
    const r = rx();
    r.uartSend('term', [1, 2, 3, 4]);
    advance(r, 80_000);
    expect(read(r, UCSR0A) & 0x08).toBe(0x08);
    expect(active(r).find((e) => e.code === 'uart-overrun')!.observation).toContain(
      '1 character was lost',
    );
    expect([read(r, UDR0), read(r, UDR0), read(r, UDR0)]).toEqual([1, 2, 3]);
    expect(read(r, UCSR0A) & 0x88).toBe(0);
  });
  it('flushes the receiver when RXEN0 is cleared', () => {
    const r = rx();
    r.uartSend('term', [7]);
    advance(r, 20_000);
    r.uno!.cpu.writeData(UCSR0B, 0);
    expect(read(r, UCSR0A) & 0x80).toBe(0);
  });
  it('stops visibly on unsupported USART modes', () => {
    const r = start(
      linked(),
      program([
        [UCSR0C, 0x46],
        [UCSR0B, 0x08],
      ]),
    );
    expect(advance(r, 100)).toBe(false);
    expect(active(r).find((e) => e.code === 'uart-mode')!.observation).toContain('synchronous');
  });
  it('transmits other frame formats on the wire (7E2 decoded by an 8N1 terminal)', () => {
    const r = start(
      linked(),
      program(
        [
          [UBRR0L, 103],
          [UCSR0C, 0x2c],
          [UCSR0B, 0x08],
          [UDR0, 0x55],
        ],
        [0xcfff],
      ),
    );
    advance(r, 30_000);
    // 7E2 0x55: data 1010101, parity 0, stops 1 1 → 8N1 sees data 0x55 & 0x7F | 0<<7 and stop 1.
    expect(text(r)).toBe('U');
    expect(active(r).find((e) => e.code === 'uart-config-mismatch')!.observation).toContain(
      '9615 baud 7E2',
    );
  });
  it('ignores writes to UDR0 while the transmitter is disabled and reports them', () => {
    const r = start(linked(), program([[UDR0, 0x41]]));
    advance(r, 30_000);
    expect(text(r)).toBe('');
    expect(active(r).some((e) => e.code === 'uart-tx-disabled')).toBe(true);
  });
});

describe('Phase 6 portable UART examples', () => {
  const run = (name: Parameters<typeof electricalExample>[0]) => {
    const p = electricalExample(name);
    validateProject(p);
    const r = new CircuitRunner(p);
    r.configure(p, 1, 1, true, hello());
    const completed = advance(r, 1_400_000);
    const terminal = r.snapshot().uart.terminals.terminal!;
    return { r, completed, out: terminal.transcript.map((e) => e.text).join('') };
  };
  it('UART echo greets and echoes', () => {
    const { r, completed, out } = run('UART echo');
    expect(completed).toBe(true);
    expect(out).toContain('Hello from the ATmega328P!');
    r.uartSend('terminal', ascii('ok\n'));
    advance(r, 600_000);
    expect(r.snapshot().uart.terminals.terminal!.transcript.at(-1)!.text).toContain('You sent: ok');
  });
  it('the broken examples explain themselves', () => {
    const swapped = run('UART TX/RX swapped');
    expect(swapped.completed).toBe(false);
    expect(active(swapped.r).map((e) => e.code)).toEqual(
      expect.arrayContaining(['uart-crossed', 'driver-conflict']),
    );
    const ground = run('UART missing ground');
    expect(ground.completed).toBe(false);
    expect(active(ground.r).map((e) => e.code)).toEqual(
      expect.arrayContaining(['uart-ground', 'uart-rx-unknown']),
    );
    const baud = run('UART baud mismatch');
    expect(baud.completed).toBe(true);
    expect(baud.out).not.toContain('Hello');
    expect(active(baud.r).map((e) => e.code)).toEqual(
      expect.arrayContaining(['uart-config-mismatch', 'uart-terminal-framing']),
    );
  });
});

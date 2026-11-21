import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getChip } from '../../app/lib/chips';
import { parseHex } from '../../app/lib/sim/hex';
import { Trace, waveStats, type BlockState } from '../../app/lib/sim/trace';
import { CLOCK_HZ, EDGE_LIMIT, Uno } from '../../app/lib/sim/uno';

const chip = getChip('atmega328p')!;
const root = resolve(__dirname, '../..');

/** A demo running on the Uno with the tracer attached, as the app runs it. */
function demo(id: string) {
  const trace = new Trace(chip);
  const uno = new Uno(parseHex(readFileSync(resolve(root, `public/sketches/${id}.hex`), 'utf8')), {
    registers: trace.traced,
  });
  const run = (ms: number, frameMs = 33) => {
    for (let t = 0; t < ms; t += frameMs) {
      uno.run((CLOCK_HZ / 1000) * frameMs);
      trace.push(uno.frame(), true);
    }
  };
  return { uno, trace, run };
}

/** The blocks in a given state after the last frame. */
const blocksIn = (trace: Trace, state: BlockState) =>
  [...trace.blocks]
    .filter(([, s]) => s === state)
    .map(([id]) => id)
    .sort();

describe('tracer: GPIO', () => {
  it('reads DDRB and PORTB, notes the pin changes and keeps the waveform', () => {
    const { trace, run } = demo('blink');
    run(2100);
    expect(trace.value('ddrb')! & (1 << 5)).toBeTruthy();
    const pb5 = trace.changes.find((c) => c.key === 'pin:PB5');
    expect(pb5).toMatchObject({ label: 'PB5' });
    expect(pb5!.count).toBeGreaterThanOrEqual(2);
    // One second high, one second low: 0.5 Hz at 50 %.
    const wave = trace.wave('PB5');
    const to = wave.at(-1)!.to;
    const stats = waveStats(wave, to - 2 * CLOCK_HZ, to);
    expect(stats.duty).toBeGreaterThan(0.45);
    expect(stats.duty).toBeLessThan(0.55);
  });

  it('marks a port active in the frame a pin changes', () => {
    const { trace, run } = demo('button');
    run(100);
    expect(trace.blocks.get('port-d')).toBe('on'); // pull-up on PD2
  });
});

describe('tracer: timers', () => {
  it('counts Timer/Counter0 overflows, about 976 a second at 16 MHz with /64', () => {
    const { trace, run } = demo('blink');
    run(1500);
    const ovf = trace.rates().find((r) => r.name === 'TIMER0_OVF')!;
    // 16 MHz / 64 / 256 = 976.6 overflows per second; the Arduino core counts time with them.
    expect(ovf.flags).toBeGreaterThan(960);
    expect(ovf.flags).toBeLessThan(990);
    expect(ovf.entered).toBeGreaterThan(960);
    expect(trace.blocks.get('timer0')).toBe('active');
    expect(trace.lastVector).toBe('TIMER0_OVF');
  });

  it('sees Fade write OCR0A and Timer0 drive PD6 with PWM', () => {
    const { trace, run } = demo('fade');
    run(1000);
    expect(trace.changes.find((c) => c.key === 'ocr0a')!.count).toBeGreaterThan(10);
    const wave = trace.wave('PD6');
    const to = wave.at(-1)!.to;
    // Fast PWM at clk/64 and TOP 0xFF: 976.6 Hz.
    expect(waveStats(wave, to - CLOCK_HZ / 20, to).hz).toBeCloseTo(976.6, -1);
  });

  it('keeps only a duty-cycle band when a pin changes too often to store', () => {
    // sbi DDRB,5 ; loop: sbi PORTB,5 ; cbi PORTB,5 ; rjmp loop  (about 2.7 MHz on PB5)
    const words = [0x9a25, 0x9a2d, 0x982d, 0xcffd];
    const flash = new Uint8Array(32 * 1024);
    words.forEach((w, i) => {
      flash[i * 2] = w & 0xff;
      flash[i * 2 + 1] = w >> 8;
    });
    const uno = new Uno(flash);
    uno.frame();
    uno.run(CLOCK_HZ / 100);
    const e = uno.frame().edges['PB5']!;
    expect(e.times).toHaveLength(0);
    expect(e.band).toBeGreaterThan(0.25);
    expect(EDGE_LIMIT).toBe(2000);
  });
});

describe('tracer: ADC', () => {
  it('sees conversions complete and the result registers change', () => {
    const { uno, trace, run } = demo('analog-read');
    uno.setAnalog(0, 1.25);
    run(1000);
    const adc = trace.rates().find((r) => r.name === 'ADC');
    expect(adc!.flags).toBeGreaterThan(3); // a reading every 250 ms
    expect(trace.value('adcsra')! & 0x80).toBeTruthy(); // ADEN
    expect(trace.value('adc')).toBe(256); // 1.25 V of 5 V
    expect(blocksIn(trace, 'off')).not.toContain('adc');
  });
});

describe('tracer: USART', () => {
  it('sees bytes go out and come in', () => {
    const { uno, trace, run } = demo('serial-hello');
    run(100);
    expect(trace.value('ucsr0b')! & 0x18).toBe(0x18); // RXEN0 and TXEN0
    expect(trace.value('ubrr0')).toBe(207); // the core's 9600 baud with U2X0 at 16 MHz
    uno.sendSerial('hi\n');
    let rx = 0;
    for (let i = 0; i < 10; i++) {
      run(33);
      rx += trace.rates().find((r) => r.name === 'USART_RX')?.flags ?? 0;
    }
    expect(rx).toBeGreaterThan(0);
    expect(trace.rates().find((r) => r.name === 'USART_TX')!.flags).toBeGreaterThan(0);
  });
});

describe('pause on event', () => {
  it('stops on the exact instruction that raised the flag', () => {
    const { uno } = demo('analog-read');
    uno.setPauseOn(['ADC']);
    let tripped: string | null = null;
    for (let i = 0; i < 100 && !tripped; i++) tripped = uno.run(CLOCK_HZ / 100);
    expect(tripped).toBe('ADC');
    // The flag is set right now, and the result is in the data registers.
    expect(uno.cpu.data[0x7a]! & 0x10).toBeTruthy(); // ADIF
    expect(uno.frame('ADC').pausedOn).toBe('ADC');
  });
});

describe('each demo lights the right blocks', () => {
  it.each([
    ['blink', ['cpu', 'timer0', 'port-b', 'interrupts'], []],
    ['fade', ['cpu', 'timer0', 'port-d'], []],
    ['analog-read', ['cpu', 'adc', 'usart0', 'timer0'], []],
    ['serial-hello', ['cpu', 'usart0', 'timer0'], []],
    ['button', ['cpu', 'port-b', 'port-d', 'timer0'], ['usart0']],
  ])('%s', (id, lit, dark) => {
    const { trace, run } = demo(id);
    const seen = new Map<string, BlockState>();
    // Over a few seconds, remember the brightest state each block reached.
    const rank = { off: 0, on: 1, active: 2 } as const;
    for (let i = 0; i < 80; i++) {
      run(33);
      for (const [b, s] of trace.blocks) if (rank[s] > rank[seen.get(b) ?? 'off']) seen.set(b, s);
    }
    for (const b of lit) expect(seen.get(b), `${id}: ${b}`).not.toBe('off');
    for (const b of dark) expect(seen.get(b) ?? 'off', `${id}: ${b}`).toBe('off');
    // Blocks no demo uses stay off.
    for (const b of ['spi', 'twi', 'comparator', 'eeprom'])
      expect(seen.get(b) ?? 'off', `${id}: ${b}`).toBe('off');
  });
  it('shows the ADC as switched on but idle when a sketch never reads it', () => {
    // Arduino's start-up code sets ADEN for every sketch; only analogRead() starts a conversion.
    const { trace, run } = demo('button');
    const states = new Set<BlockState>();
    for (let i = 0; i < 30; i++) {
      run(33);
      states.add(trace.blocks.get('adc')!);
    }
    expect([...states]).toEqual(['on']);
  });
});

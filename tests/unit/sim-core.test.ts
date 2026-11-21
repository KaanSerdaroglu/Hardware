import { describe, expect, it } from 'vitest';
import { Engine } from '../../app/lib/sim/engine';
import { HexError, hexDataBytes, parseHex } from '../../app/lib/sim/hex';
import type { FromWorker } from '../../app/lib/sim/protocol';
import { CLOCK_HZ, Uno } from '../../app/lib/sim/uno';

/** Intel HEX for a list of 16-bit instruction words starting at address 0. */
function hexOf(words: number[]): string {
  const bytes = words.flatMap((w) => [w & 0xff, w >> 8]);
  const record = (addr: number, type: number, data: number[]) => {
    const all = [data.length, addr >> 8, addr & 0xff, type, ...data];
    const sum = (0x100 - (all.reduce((a, b) => a + b, 0) & 0xff)) & 0xff;
    return `:${[...all, sum].map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join('')}`;
  };
  const lines: string[] = [];
  for (let i = 0; i < bytes.length; i += 16) lines.push(record(i, 0, bytes.slice(i, i + 16)));
  lines.push(record(0, 1, []));
  return lines.join('\n');
}

// sbi DDRB,5 ; loop: sbi PORTB,5 ; cbi PORTB,5 ; rjmp loop  (toggles PB5 as fast as it can)
const TOGGLE = [0x9a25, 0x9a2d, 0x982d, 0xcffd];
// sbi DDRB,5 ; sbi PORTB,5 ; loop: rjmp loop  (PB5 steady high)
const STEADY = [0x9a25, 0x9a2d, 0xcfff];

describe('Intel HEX', () => {
  it('loads data records into flash and counts their bytes', () => {
    const text = hexOf(TOGGLE);
    const flash = parseHex(text);
    expect([...flash.slice(0, 4)]).toEqual([0x25, 0x9a, 0x2d, 0x9a]);
    expect(hexDataBytes(text)).toBe(8);
  });

  it('rejects broken files with a clear message', () => {
    expect(() => parseHex('hello')).toThrow(HexError);
    expect(() => parseHex(':0400000025>A2D9A00\n')).toThrow(/not an Intel HEX record/);
    const bad = hexOf(TOGGLE).replace(/..\n/, '00\n');
    expect(() => parseHex(bad)).toThrow(/checksum/);
    expect(() => parseHex(hexOf(TOGGLE).split('\n')[0]!)).toThrow(/no end-of-file/);
  });
});

describe('Uno', () => {
  it('reports a pin driven high as a steady output', () => {
    const uno = new Uno(parseHex(hexOf(STEADY)));
    uno.run(1000);
    const pb5 = uno.frame().pins.find((p) => p.name === 'PB5')!;
    expect(pb5).toMatchObject({ mode: 'output', high: true, pwm: false });
  });

  it('measures how long a fast-toggling pin is high, and calls it PWM', () => {
    const uno = new Uno(parseHex(hexOf(TOGGLE)));
    uno.frame();
    uno.run(16_000);
    const frame = uno.frame();
    const pb5 = frame.pins.find((p) => p.name === 'PB5')!;
    expect(pb5.pwm).toBe(true);
    // sbi takes 2 cycles, cbi 2 and rjmp 2: the pin is high for about a third of the time.
    expect(pb5.duty).toBeGreaterThan(0.25);
    expect(pb5.duty).toBeLessThan(0.45);
    // The L LED on the board follows D13 (PB5).
    expect(frame.leds.L).toBeCloseTo(pb5.duty, 5);
  });

  it('keeps time at 16 MHz', () => {
    const uno = new Uno(parseHex(hexOf(STEADY)));
    uno.run(CLOCK_HZ / 10);
    expect(uno.timeMs).toBeGreaterThanOrEqual(100);
    expect(uno.timeMs).toBeLessThan(100.01);
  });
});

describe('Engine', () => {
  it('runs at the chosen speed against the clock, and steps', () => {
    let now = 0;
    const timers: (() => void)[] = [];
    const posts: FromWorker[] = [];
    const engine = new Engine(
      (m) => posts.push(m),
      () => now,
      (fn) => {
        timers.push(fn);
        return 0 as unknown as ReturnType<typeof setTimeout>;
      },
    );
    const lastFrame = () => {
      const f = posts.filter((p) => p.type === 'frame').at(-1);
      return f?.type === 'frame' ? f : undefined;
    };
    engine.handle({ type: 'load', flash: parseHex(hexOf(STEADY)) });
    engine.handle({ type: 'run' });
    now = 100;
    timers.shift()!();
    // 100 ms of wall time at 1× is 100 ms of chip time.
    expect(lastFrame()!.frame.timeMs).toBeCloseTo(100, 0);
    engine.handle({ type: 'speed', speed: 0.01 });
    now = 200;
    timers.shift()!();
    expect(lastFrame()!.frame.timeMs).toBeCloseTo(101, 0);
    engine.handle({ type: 'pause' });
    expect(lastFrame()!.running).toBe(false);
    const before = lastFrame()!.frame.timeMs;
    engine.handle({ type: 'step', unit: 'ms' });
    expect(lastFrame()!.frame.timeMs - before).toBeCloseTo(1, 1);
    engine.handle({ type: 'reset' });
    expect(lastFrame()!.frame.timeMs).toBe(0);
  });
});

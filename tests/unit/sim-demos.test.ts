import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseHex } from '../../app/lib/sim/hex';
import { CLOCK_HZ, Uno, type UnoFrame } from '../../app/lib/sim/uno';

// The demos as compiled by `npm run build:sketches`; these tests wait until that has run.
const root = resolve(__dirname, '../..');
const built = existsSync(resolve(root, 'content/sketches/manifest.json'));
const load = (id: string) =>
  new Uno(parseHex(readFileSync(resolve(root, `public/sketches/${id}.hex`), 'utf8')));

/** Runs `ms` of chip time in frames of `frameMs`, returning every frame. */
function run(uno: Uno, ms: number, frameMs = 10): UnoFrame[] {
  const frames: UnoFrame[] = [];
  for (let t = 0; t < ms; t += frameMs) {
    uno.run((CLOCK_HZ / 1000) * frameMs);
    frames.push(uno.frame());
  }
  return frames;
}
const pin = (f: UnoFrame, name: string) => f.pins.find((p) => p.name === name)!;
const serial = (frames: UnoFrame[]) => frames.map((f) => f.serialOut).join('');

describe.skipIf(!built)('demo sketches on the simulated Uno', () => {
  it('Blink: D13 (PB5) is high for a second, then low for a second', () => {
    const uno = load('blink');
    const frames = run(uno, 2500, 50);
    const at = (ms: number) => pin(frames[Math.round(ms / 50) - 1]!, 'PB5');
    expect(at(500)).toMatchObject({ mode: 'output', high: true });
    expect(at(1500)).toMatchObject({ mode: 'output', high: false });
    expect(at(2400)).toMatchObject({ high: true });
    expect(frames[9]!.leds.L).toBe(1);
  });

  it('Fade: D6 (PD6) carries PWM whose duty cycle rises and falls', () => {
    const uno = load('fade');
    const duties = run(uno, 3200, 20).map((f) => pin(f, 'PD6'));
    const pwm = duties.filter((p) => p.pwm);
    expect(pwm.length).toBeGreaterThan(50);
    const values = pwm.map((p) => p.duty);
    expect(Math.max(...values)).toBeGreaterThan(0.8);
    expect(Math.min(...values)).toBeLessThan(0.2);
  });

  it('AnalogRead: prints the voltage on A0 as a number from 0 to 1023', () => {
    const uno = load('analog-read');
    uno.setAnalog(0, 2.5);
    const out = serial(run(uno, 600));
    expect(out).toMatch(/A0 = 51[12] {2}\(2\.50 V\)/);
    uno.setAnalog(0, 5);
    expect(serial(run(uno, 600))).toMatch(/A0 = 1023/);
  });

  it('Serial: says hello, then echoes a line typed into the monitor', () => {
    const uno = load('serial-hello');
    expect(serial(run(uno, 200))).toContain('Hello from the ATmega328P!');
    uno.sendSerial('ping\n');
    const frames = run(uno, 200);
    expect(serial(frames)).toContain('You sent: ping');
    expect(frames.some((f) => f.leds.TX === 1)).toBe(true);
  });

  it('Button: D13 lights while the button on D2 (PD2) is held', () => {
    const uno = load('button');
    let frames = run(uno, 50);
    expect(pin(frames.at(-1)!, 'PD2')).toMatchObject({ mode: 'pullup', high: true });
    expect(pin(frames.at(-1)!, 'PB5').high).toBe(false);
    uno.setInput('PD2', false);
    frames = run(uno, 20);
    expect(pin(frames.at(-1)!, 'PD2').high).toBe(false);
    expect(pin(frames.at(-1)!, 'PB5').high).toBe(true);
    uno.setInput('PD2', undefined);
    frames = run(uno, 20);
    expect(pin(frames.at(-1)!, 'PB5').high).toBe(false);
  });
});

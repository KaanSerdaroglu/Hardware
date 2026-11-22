// @vitest-environment node
/**
 * The simulated Pico running the committed demos with the committed boot ROM: each must do on
 * the simulated RP2040 what it does on a real Pico, in simulated time.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseHex } from '../../app/lib/sim/hex';
import {
  FLASH_BASE,
  FLASH_BYTES,
  MISSING_FLOAT_EVENT,
  Pico,
  PICO_CLOCK_HZ,
} from '../../app/lib/pico/pico';
import type { PicoSketchManifest } from '../../app/schemas';

const root = join(import.meta.dirname, '..', '..');
const bootrom = new Uint8Array(
  readFileSync(join(root, 'public', 'sketches', 'pico', 'bootrom.bin')),
);
const manifest = JSON.parse(
  readFileSync(join(root, 'content', 'pico', 'sketches', 'manifest.json'), 'utf8'),
) as PicoSketchManifest;
const flashOf = (id: string) =>
  parseHex(
    readFileSync(join(root, 'public', 'sketches', 'pico', `${id}.hex`), 'utf8'),
    FLASH_BYTES,
    FLASH_BASE,
  );
const ms = (n: number) => (PICO_CLOCK_HZ / 1000) * n;

/** Runs a demo for `msTotal` of simulated time, in frames of `msFrame`. */
function runFor(pico: Pico, msTotal: number, msFrame = 10) {
  const frames = [];
  for (let t = 0; t < msTotal; t += msFrame) {
    pico.run(ms(msFrame));
    frames.push(pico.frame());
  }
  return frames;
}

describe('the simulated Pico', () => {
  it('blinks the LED on GP25 every half second', () => {
    const pico = new Pico(flashOf('blink'), bootrom);
    const frames = runFor(pico, 2600, 50);
    const toggles = frames.reduce((n, f) => n + (f.edges.GPIO25?.times.length ?? 0), 0);
    // On at about 0, off at 500, on at 1000, … : five changes in 2.6 s (after start-up).
    expect(toggles).toBeGreaterThanOrEqual(5);
    expect(toggles).toBeLessThanOrEqual(6);
    const times = frames.flatMap((f) => f.edges.GPIO25?.times ?? []);
    expect((times[2]! - times[1]!) / ms(1)).toBeCloseTo(500, -1);
    expect(frames.at(-1)!.pins[25]!.mode).toBe('output');
  });

  it('prints over UART0 and echoes what is typed', () => {
    const pico = new Pico(flashOf('hello'), bootrom);
    let out = runFor(pico, 1500)
      .map((f) => f.serialOut)
      .join('');
    expect(out).toContain('Hello from the Pico! (0)');
    pico.sendSerial('x');
    out = runFor(pico, 200)
      .map((f) => f.serialOut)
      .join('');
    expect(out).toContain('You typed: x');
  });

  it('fades the LED with PWM', () => {
    const pico = new Pico(flashOf('fade'), bootrom);
    const frames = runFor(pico, 3000, 100);
    const duties = frames.map((f) => f.leds.LED!);
    expect(Math.max(...duties)).toBeGreaterThan(0.7);
    expect(Math.min(...duties.slice(5))).toBeLessThan(0.3);
    expect(frames.some((f) => f.pins[25]!.pwm)).toBe(true);
  });

  it('reads the temperature the simulator sets', () => {
    const pico = new Pico(flashOf('temperature'), bootrom, { celsius: 27 });
    expect(
      runFor(pico, 1200)
        .map((f) => f.serialOut)
        .join(''),
    ).toMatch(/Temperature: 2[67]\.\d C/);
    pico.setCelsius(40);
    expect(
      runFor(pico, 1100)
        .map((f) => f.serialOut)
        .join(''),
    ).toMatch(/Temperature: (39\.\d|40\.\d) C/);
  });

  it('runs PIO in simulated time: the PIO blink toggles every half second', () => {
    const pico = new Pico(flashOf('pio-blink'), bootrom);
    const times = runFor(pico, 2100, 100).flatMap((f) => f.edges.GPIO25?.times ?? []);
    expect(times.length).toBeGreaterThanOrEqual(3);
    // Each half is (count + 1) loops of one cycle plus the two other instructions.
    expect((times[2]! - times[1]!) / ms(1)).toBeCloseTo(500, -1);
  });

  it('steps through a demo line by line', () => {
    const pico = new Pico(flashOf('blink'), bootrom);
    pico.setLines(manifest.sketches.find((s) => s.id === 'blink')!.lines);
    const lines: string[] = [];
    for (let i = 0; i < 6; i++) {
      pico.armLineStep();
      lines.push(pico.run(ms(2000)) ?? 'none');
    }
    // Line 13 (the loop's test) is reached only on later turns of the loop.
    expect(lines).toEqual(['line:10', 'line:11', 'line:12', 'line:14', 'line:15', 'line:16']);
  });

  it('stops with a clear event when a program calls the left-out ROM float routines', () => {
    const pico = new Pico(flashOf('blink'), bootrom);
    // The stub is the only "bkpt 0xf1" (bytes f1 be) in the ROM.
    let at = -1;
    for (let i = 0; i < bootrom.length - 1; i += 2)
      if (bootrom[i] === 0xf1 && bootrom[i + 1] === 0xbe) at = i;
    expect(at).toBeGreaterThan(0);
    pico.mcu.core.PC = at;
    expect(pico.run(ms(1))).toBe(MISSING_FLOAT_EVENT);
  });
});

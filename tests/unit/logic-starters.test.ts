// @vitest-environment node
import { readFileSync } from 'node:fs';
import { runYosys } from '@yowasp/yosys';
import { HeadlessCircuit } from 'digitaljs';
import { describe, expect, test } from 'vitest';
import { LogicRun, prepareCircuit, type DjsCircuitLike } from '../../app/lib/logic/circuit';
import { synthesize, type RunYosys } from '../../app/lib/logic/synth';

/** Synthesises a starter with the real Yosys and runs it in DigitalJS, as the lab does. */
async function build(id: string) {
  const r = await synthesize(
    runYosys as RunYosys,
    readFileSync(`content/logic/starters/${id}.v`, 'utf8'),
  );
  if (!r.ok) throw new Error(r.log);
  const { circuit, ports } = prepareCircuit(r.circuit);
  return new LogicRun(new HeadlessCircuit(circuit) as unknown as DjsCircuitLike, ports);
}

describe('starter modules behave as described', { timeout: 60_000 }, () => {
  test('gates: AND, OR, XOR and NOT for all four input pairs', async () => {
    const run = await build('gates');
    for (const a of [0, 1])
      for (const b of [0, 1]) {
        run.set('a', a);
        run.set('b', b);
        expect(run.values()).toMatchObject({
          y_and: a & b,
          y_or: a | b,
          y_xor: a ^ b,
          y_not: 1 - a,
        });
      }
  });

  test('multiplexer: sel picks a or b', async () => {
    const run = await build('mux');
    for (const a of [0, 1])
      for (const b of [0, 1])
        for (const sel of [0, 1]) {
          run.set('a', a);
          run.set('b', b);
          run.set('sel', sel);
          expect(run.values().y).toBe(sel ? b : a);
        }
  });

  test('adder: every 4-bit sum, with the carry', async () => {
    const run = await build('adder');
    for (let a = 0; a < 16; a++)
      for (let b = 0; b < 16; b++) {
        run.set('a', a);
        run.set('b', b);
        expect(run.values(), `${a} + ${b}`).toMatchObject({ y: (a + b) & 15, carry: (a + b) >> 4 });
      }
  });

  test('counter: counts on each clock tick, wraps at 16, and resets', async () => {
    const run = await build('counter');
    run.set('reset', 1);
    run.tick();
    expect(run.values().count).toBe(0);
    run.set('reset', 0);
    for (let i = 1; i <= 17; i++) {
      run.tick();
      expect(run.values().count).toBe(i % 16);
    }
    run.set('reset', 1);
    run.tick();
    expect(run.values().count).toBe(0);
    // Two samples per tick, at most 64 ticks kept.
    expect(run.samples.length).toBeLessThanOrEqual(128);
    expect(run.samples.at(-1)!.half % 2).toBe(0);
  });

  test('traffic light: red, green, yellow, red, one lamp at a time', async () => {
    const run = await build('traffic');
    run.set('reset', 1);
    run.tick();
    run.set('reset', 0);
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const v = run.values();
      expect(Number(v.red) + Number(v.green) + Number(v.yellow)).toBe(1);
      seen.push(v.red ? 'red' : v.green ? 'green' : 'yellow');
      run.tick();
    }
    expect(seen).toEqual(['red', 'green', 'yellow', 'red']);
  });

  test('every starter synthesises in under a second here', async () => {
    for (const id of ['gates', 'mux', 'adder', 'counter', 'traffic']) {
      const r = await synthesize(
        runYosys as RunYosys,
        readFileSync(`content/logic/starters/${id}.v`, 'utf8'),
      );
      expect(r.ok, id).toBe(true);
      expect(r.ms, id).toBeLessThan(1000);
    }
  });
});

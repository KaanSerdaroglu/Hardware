import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { electricalExample, EXAMPLES } from '../../app/lib/circuit/electrical/examples';
import { ElectricalNetwork } from '../../app/lib/circuit/electrical/network';
import type { Drives } from '../../app/lib/circuit/electrical/types';
import { NPN_PROFILE } from '../../app/lib/circuit/electrical/npn';
import { CircuitRunner } from '../../app/lib/circuit/electrical/runner';
import { solve, type Circuit } from '../../app/lib/circuit/electrical/solver';
import { validateProject } from '../../app/lib/circuit/project';
import { parseHex } from '../../app/lib/sim/hex';
import type { CircuitProject } from '../../app/schemas/circuit';

const high = { PB5: { mode: 'output' as const, high: true } };
const errors = (r: ReturnType<ElectricalNetwork['solve']>) =>
  r.findings.filter((f) => f.severity === 'error');
function resistance(p: CircuitProject, id: string, ohms: number) {
  const c = p.components.find((c) => c.id === id)!;
  if (c.kind !== 'resistor') throw new Error('Expected resistor');
  c.parameters.ohms = ohms;
}
function remove(p: CircuitProject, id: string) {
  p.components = p.components.filter((c) => c.id !== id);
  p.wires = p.wires.filter((w) => w.from.component !== id && w.to.component !== id);
}
function advance(r: CircuitRunner, cycles: number) {
  const end = r.cycle + cycles;
  while (r.cycle < end && r.step()) {
    /* instruction time, not display time */
  }
}
function runner(p: CircuitProject, button = false) {
  const r = new CircuitRunner(p);
  r.configure(
    p,
    1,
    1,
    true,
    button
      ? parseHex(readFileSync('public/sketches/button.hex', 'utf8'))
      : new Uint8Array([0xff, 0xcf]),
  );
  return r;
}

describe('Phase 5 conservative grounded-emitter switching', () => {
  it('keeps every example portable and physically connectable', () => {
    for (const name of EXAMPLES)
      expect(() => validateProject(electricalExample(name))).not.toThrow();
  });
  it.each([
    { ib: 0.001, ic: 0.01, vbeMin: 0.65, vbeMax: 0.85, vceMax: 0.2 },
    { ib: 0.005, ic: 0.05, vbeMin: 0, vbeMax: 0.95, vceMax: 0.3 },
  ])(
    'stays within the cited saturation bounds at $ic A collector / $ib A base',
    ({ ib, ic, vbeMin, vbeMax, vceMax }) => {
      // onsemi 2N3904/D rev 3 p. 2, pulsed tests. These bounds are reference checks,
      // not a fit to active-region gain or a guarantee of continuous physical operation.
      const c: Circuit = {
        sources: [{ id: 'supply', node: '5', volts: 5 }],
        devices: [
          { kind: 'resistor', id: 'rb', a: '5', b: 'b', ohms: (5 - 0.65 - 50 * ib) / ib },
          { kind: 'resistor', id: 'rc', a: '5', b: 'c', ohms: (5 - 0.1 - 2 * ic) / ic },
          { kind: 'npn', id: 'q', base: 'b', collector: 'c', emitter: '0', ...NPN_PROFILE },
        ],
      };
      const result = solve(c);
      expect(result.status).toBe('solved');
      expect(result.amps!['q:base']).toBeCloseTo(ib, 10);
      expect(result.amps!.q).toBeCloseTo(ic, 10);
      expect(result.amps!.rb).toBeCloseTo(ib, 10);
      expect(result.amps!.rc).toBeCloseTo(ic, 10);
      expect(result.volts!.b).toBeGreaterThanOrEqual(vbeMin);
      expect(result.volts!.b).toBeLessThanOrEqual(vbeMax);
      expect(result.volts!.c).toBeLessThanOrEqual(vceMax);
      expect(result.residual).toBeLessThan(1e-9);
    },
  );
  it('has defined startup and off states, then conserves all terminal currents when saturated', () => {
    const n = new ElectricalNetwork(electricalExample('NPN switch'));
    for (const drive of [{}, { PB5: { mode: 'output', high: false } }] as Drives[]) {
      const off = n.solve(drive);
      expect(errors(off)).toEqual([]);
      expect(off.transistors.switch?.state).toBe('Off');
      expect(off.transistors.switch?.vce).toBeCloseTo(5, 8);
      expect(off.amps.switch).toBe(0);
      expect(off.amps.led).toBe(0);
    }
    const on = n.solve(high);
    expect(errors(on)).toEqual([]);
    expect(on.transistors.switch?.state).toBe('Saturated switch');
    const vce = on.transistors.switch!.vce!;
    expect(vce).toBeCloseTo(0.1 + 2 * on.amps.switch!, 9);
    expect(on.amps.load).toBeCloseTo((5 - vce) / 1000, 9);
    expect(on.amps.led).toBeCloseTo((5 - 1.6 - vce) / 1010, 9);
    expect(on.amps.switch).toBeCloseTo(on.amps.load! + on.amps.led!, 9);
    expect(on.amps['switch:emitter']).toBeCloseTo(on.amps.switch! + on.amps['switch:base']!, 9);
    expect(on.amps['gpio:PB5']).toBeCloseTo(on.amps['switch:base']! + on.amps['base-pulldown']!, 9);
  });
  it('explains weak base drive and resolves it with a smaller external resistor', () => {
    const p = electricalExample('NPN weak base drive');
    const weak = new ElectricalNetwork(p).solve(high);
    expect(errors(weak)).toEqual([]);
    expect(weak.transistors.switch?.state).toBe('Limited base drive');
    expect(weak.amps.switch).toBeCloseTo(10 * weak.amps['switch:base']!, 9);
    expect(weak.amps.led).toBe(0);
    expect(weak.findings.find((f) => f.code === 'npn-base-drive')).toMatchObject({
      severity: 'warning',
      source: 'npn',
      affected: expect.arrayContaining(['switch']),
    });
    resistance(p, 'base-resistor', 2200);
    expect(new ElectricalNetwork(p).solve(high).transistors.switch?.state).toBe('Saturated switch');
  });
  it.each(['base', 'collector', 'emitter'])(
    'stops on an unconnected %s and clears all transistor measurements',
    (terminal) => {
      const p = electricalExample('NPN switch');
      p.wires = p.wires.filter(
        (w) => ![w.from, w.to].some((t) => t.component === 'switch' && t.terminal === terminal),
      );
      const result = new ElectricalNetwork(p).solve(high);
      expect(result.findings.some((f) => f.code === 'npn-disconnected')).toBe(true);
      expect(result.transistors.switch?.state).toBe('Unknown');
      for (const id of ['switch', 'switch:base', 'switch:emitter'])
        expect(result.amps[id]).toBeNull();
    },
  );
  it('reports swapped collector/emitter and unsupported emitter-follower wiring', () => {
    const p = electricalExample('NPN switch');
    for (const w of p.wires)
      for (const t of [w.from, w.to])
        if (t.component === 'switch') {
          if (t.terminal === 'collector') t.terminal = 'emitter';
          else if (t.terminal === 'emitter') t.terminal = 'collector';
        }
    expect(
      new ElectricalNetwork(p).solve(high).findings.some((f) => f.code === 'npn-emitter'),
    ).toBe(true);
  });
  it.each(['base-node', 'uno-1'])('reports a collector short to %s', (target) => {
    const p = electricalExample('NPN switch');
    p.wires.push({
      id: 'short',
      from: { component: 'collector-node', terminal: 'node' },
      to: { component: target, terminal: target === 'uno-1' ? 'IOH.7' : 'node' },
      color: '#777777',
      bends: [],
    });
    expect(
      new ElectricalNetwork(p).solve(high).findings.some((f) => f.code === 'npn-terminal-short'),
    ).toBe(true);
  });
  it('warns when base is tied to emitter and keeps the forced-off state', () => {
    const p = electricalExample('NPN switch');
    p.wires.push({
      id: 'base-ground',
      from: { component: 'base-node', terminal: 'node' },
      to: { component: 'uno-1', terminal: 'IOH.7' },
      color: '#777777',
      bends: [],
    });
    const result = new ElectricalNetwork(p).solve(high);
    expect(errors(result)).toEqual([]);
    expect(result.transistors.switch?.state).toBe('Off');
    expect(result.findings.some((f) => f.code === 'npn-base-grounded')).toBe(true);
  });
  it('rejects excessive base/collector current and explains direct GPIO drive', () => {
    const p = electricalExample('NPN switch');
    remove(p, 'base-resistor');
    p.wires.push({
      id: 'direct',
      from: { component: 'uno-1', terminal: 'IOH.6' },
      to: { component: 'base-node', terminal: 'node' },
      color: '#777777',
      bends: [],
    });
    resistance(p, 'load', 50);
    const result = new ElectricalNetwork(p).solve(high);
    expect(result.findings.map((f) => f.code)).toEqual(
      expect.arrayContaining([
        'npn-base-resistor',
        'npn-base-current',
        'npn-collector-current',
        'gpio-current',
      ]),
    );
  });
  it('detects excessive transistor dissipation even below base and collector current ceilings', () => {
    const p = electricalExample('NPN switch');
    resistance(p, 'base-resistor', 1000);
    resistance(p, 'load', 60);
    const result = new ElectricalNetwork(p).solve(high);
    expect(result.amps['switch:base']).toBeLessThan(0.005);
    expect(result.amps.switch).toBeLessThan(0.05);
    expect(result.findings.some((f) => f.code === 'npn-power')).toBe(true);
  });
  it('never invents a floating-base voltage or off-state leakage through an LED-only load', () => {
    for (const id of ['base-pulldown', 'load']) {
      const p = electricalExample('NPN switch');
      remove(p, id);
      const result = new ElectricalNetwork(p).solve();
      expect(result.transistors.switch?.state).toBe('Unknown');
      expect(result.findings.some((f) => f.code === 'npn-unknown' && f.severity === 'error')).toBe(
        true,
      );
      expect(result.amps.switch).toBeNull();
    }
  });
  it('counts both transistor branches toward the solver budget', () => {
    const result = solve({
      sources: [],
      devices: Array.from({ length: 33 }, (_, i) => ({
        kind: 'npn',
        id: `q${i}`,
        base: '0',
        collector: '0',
        emitter: '0',
        ...NPN_PROFILE,
      })),
    });
    expect(result.status).toBe('invalid');
    expect(result.diagnostics[0]?.code).toBe('capacity');
  });
  it('runs the real button firmware through transistor off/on/off and retains corrected fault history', () => {
    const p = electricalExample('NPN switch'),
      r = runner(p, true);
    advance(r, 300000);
    expect(r.reading.transistors.switch?.state).toBe('Off');
    r.button('button', true);
    advance(r, 1600000);
    expect(errors(r.reading)).toEqual([]);
    expect(r.reading.transistors.switch?.state).toBe('Saturated switch');
    const cycle = r.cycle;
    resistance(p, 'base-resistor', 10);
    r.configure(p, 2, 2, false);
    expect(r.cycle).toBe(cycle);
    expect(r.step()).toBe(false);
    expect(r.events.some((e) => !e.resolved && e.code === 'npn-base-current')).toBe(true);
    resistance(p, 'base-resistor', 2200);
    r.configure(p, 3, 3, false);
    expect(r.events.some((e) => e.resolved && e.code === 'npn-base-current')).toBe(true);
    expect(r.step()).toBe(true);
    r.button('button', false);
    advance(r, 1600000);
    expect(errors(r.reading)).toEqual([]);
    expect(r.reading.transistors.switch?.state).toBe('Off');
  });
  it('couples timer PWM independently of display snapshots and step chunk boundaries', () => {
    const p = electricalExample('NPN switch');
    p.wires.find((w) => w.to.component === 'base-resistor')!.from.terminal = 'IOL.7';
    const a = runner(p),
      b = runner(p);
    for (const r of [a, b]) {
      const cpu = r.uno!.cpu;
      cpu.writeData(0x2a, 64);
      cpu.writeData(0x47, 128);
      cpu.writeData(0x44, 0x83);
      cpu.writeData(0x45, 1);
    }
    advance(a, 10000);
    for (let i = 0; i < 10; i++) {
      advance(b, 1000);
      b.snapshot();
    }
    expect(errors(a.reading)).toEqual([]);
    expect(b.cycle).toBe(a.cycle);
    expect(b.reading).toEqual(a.reading);
    expect(b.snapshot().trace).toEqual(a.snapshot().trace);
    expect(a.snapshot().trace.some((e) => e.pin === 'PD6' && e.level)).toBe(true);
    expect(a.snapshot().trace.some((e) => e.pin === 'PD6' && e.level === false)).toBe(true);
  });
});

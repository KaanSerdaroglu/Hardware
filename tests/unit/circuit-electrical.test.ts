import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ElectricalNetwork } from '../../app/lib/circuit/electrical/network';
import { CircuitRunner } from '../../app/lib/circuit/electrical/runner';
import { electricalExample } from '../../app/lib/circuit/electrical/examples';
import { newProject, validateProject } from '../../app/lib/circuit/project';
import { makeComponent } from '../../app/lib/circuit/catalog';
import { parseHex } from '../../app/lib/sim/hex';
import type { CircuitProject } from '../../app/schemas/circuit';
import { CircuitSession } from '../../app/lib/circuit/session';
import { circuitChipPinOfHeader } from '../../app/lib/circuit/electrical/pins';
import { chipPinOfHeader } from '../../app/lib/sim/unoPins';
import { InputValidity } from '../../app/lib/circuit/electrical/inputValidity';
import { CPU, avrInstruction } from 'avr8js';

const flash = (words = [0xcfff]) => {
  const f = new Uint8Array(32768);
  words.forEach((w, i) => {
    f[i * 2] = w & 255;
    f[i * 2 + 1] = w >> 8;
  });
  return f;
};
function runner(p: CircuitProject, image: Uint8Array = flash()) {
  const r = new CircuitRunner(p);
  r.configure(p, 1, 1, true, image);
  return r;
}
function advance(r: CircuitRunner, cycles: number) {
  const end = r.cycle + cycles;
  while (r.cycle < end) {
    if (!r.step()) break;
  }
}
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
const activeErrors = (r: CircuitRunner) =>
  r.events.filter((e) => !e.resolved && e.severity === 'error');

describe('Phase 4 electrical profiles and diagnostics', () => {
  it('uses the same official header mapping as the existing Uno explorer', () => {
    // RESET/PC6 is intentionally excluded: the Uno's reset-disable fuse is not modeled.
    expect(circuitChipPinOfHeader).toEqual(
      new Map([...chipPinOfHeader].filter(([, pin]) => pin !== 'PC6')),
    );
    for (const name of [
      'Powered LED',
      'Voltage divider',
      'Button and GPIO',
      'PWM LED',
      'Potentiometer and ADC',
    ] as const)
      expect(() => validateProject(electricalExample(name))).not.toThrow();
  });
  it('solves a divider, reports direction, and keeps unused breadboard holes out of the budget', () => {
    const p = electricalExample('Voltage divider');
    validateProject(p);
    const result = new ElectricalNetwork(p).solve();
    expect(result.pins.PC0).toBeCloseTo(2.5, 8);
    expect(result.amps.upper).toBeCloseTo(0.0025, 8);
    expect(result.amps.lower).toBeCloseTo(0.0025, 8);
    expect(result.directions.upper).toBe('A → B');
    expect(result.findings.some((f) => f.code === 'indeterminate-input')).toBe(true);
    expect(result.findings.filter((f) => f.severity === 'error')).toEqual([]);
  });
  it('matches the reference LED equation and detects reverse polarity and missing current limiting', () => {
    const p = electricalExample('Powered LED');
    expect(new ElectricalNetwork(p).solve().amps.led).toBeCloseTo((5 - 1.6) / 340, 8);
    const ledWire = p.wires.find((w) => w.to.terminal === 'anode')!;
    const groundWire = p.wires.find((w) => w.from.terminal === 'cathode')!;
    ledWire.to.terminal = 'cathode';
    groundWire.from.terminal = 'anode';
    const reversed = new ElectricalNetwork(p).solve();
    expect(reversed.amps.led).toBe(0);
    expect(reversed.findings.some((f) => f.code === 'reverse-bias')).toBe(true);
    ledWire.to.terminal = 'anode';
    groundWire.from.terminal = 'cathode';
    const resistor = p.components.find((c) => c.kind === 'resistor')!;
    if (resistor.kind === 'resistor') resistor.parameters.ohms = 1;
    expect(
      new ElectricalNetwork(p).solve().findings.some((f) => f.code === 'junction-current'),
    ).toBe(true);
  });
  it('rejects ideal supply shorts before publishing fabricated measurements', () => {
    const p = electricalExample('Powered LED');
    connect(p, 'uno-1/POWER.5', 'uno-1/POWER.6');
    const r = runner(p);
    r.start();
    expect(r.running).toBe(false);
    expect(activeErrors(r).some((e) => e.code === 'supply-short')).toBe(true);
    expect(Object.values(r.reading.volts).every((v) => v === null)).toBe(true);
  });
  it('preserves known measurements beside a floating island, and stops a floating digital read', () => {
    const p = electricalExample('Powered LED');
    p.components.push(makeComponent('resistor', 'floating'));
    connect(p, 'floating/a', 'uno-1/IOL.3');
    const r = runner(p, flash([0x994a, 0xcfff])); // SBIC PIND,2
    expect(r.reading.amps.led).toBeCloseTo(0.01);
    expect(r.reading.pins.PD2).toBeNull();
    expect(r.step()).toBe(false);
    expect(r.cycle).toBe(0);
    expect(activeErrors(r).some((e) => e.code === 'unknown-read')).toBe(true);
  });
  it('detects opposite output drivers and excessive GPIO current', () => {
    const p = newProject();
    connect(p, 'uno-1/IOL.3', 'uno-1/IOL.4');
    const result = new ElectricalNetwork(p).solve({
      PD2: { mode: 'output', high: true },
      PD3: { mode: 'output', high: false },
    });
    expect(result.findings.some((f) => f.code === 'driver-conflict')).toBe(true);
    p.wires = [];
    p.components.push(makeComponent('resistor', 'load'));
    const load = p.components.at(-1)!;
    if (load.kind === 'resistor') load.parameters.ohms = 100;
    connect(p, 'uno-1/IOL.3', 'load/a');
    connect(p, 'load/b', 'uno-1/POWER.6');
    const loaded = new ElectricalNetwork(p).solve({ PD2: { mode: 'output', high: true } });
    expect(loaded.amps['gpio:PD2']).toBeCloseTo(0.04, 8);
    expect(loaded.findings.some((f) => f.code === 'gpio-current')).toBe(true);
  });
  it('supports exact pot endpoints and checks track power', () => {
    const p = electricalExample('Potentiometer and ADC');
    const pot = p.components.find((c) => c.kind === 'potentiometer')!;
    if (pot.kind !== 'potentiometer') throw new Error('fixture');
    for (const position of [0, 0.001, 0.5, 0.999, 1]) {
      pot.parameters.position = position;
      expect(new ElectricalNetwork(p).solve().pins.PC0).toBeCloseTo(5 * (1 - position), 7);
    }
    pot.parameters.ohms = 10;
    expect(new ElectricalNetwork(p).solve().findings.some((f) => f.code === 'passive-power')).toBe(
      true,
    );
  });
  it('does not silently accept connected unsupported parts or excessive network size', () => {
    const p = newProject();
    p.components.push(makeComponent('uart', 'q'));
    connect(p, 'q/GND', 'uno-1/POWER.6');
    // Phase 6: a wired UART terminal is a supported part, not an unsupported component.
    expect(
      new ElectricalNetwork(p).solve().findings.some((f) => f.code === 'unsupported-component'),
    ).toBe(false);
    p.components.pop();
    p.wires = [];
    for (let i = 0; i < 34; i++) {
      p.components.push(makeComponent('resistor', `r${i}`));
      connect(p, `r${i}/a`, 'uno-1/POWER.5');
    }
    expect(new ElectricalNetwork(p).solve().findings.some((f) => f.code === 'capacity')).toBe(true);
  });
  it('models a diode forward drop and flags the 3.3 V supply budget', () => {
    const p = electricalExample('Powered LED');
    const index = p.components.findIndex((c) => c.kind === 'led');
    p.components[index] = makeComponent('diode', 'led');
    expect(new ElectricalNetwork(p).solve().amps.led).toBeCloseTo(4.4 / 340, 7);
    const power = p.wires.find((w) => w.from.terminal === 'POWER.5')!;
    power.from.terminal = 'POWER.4';
    const load = p.components.find((c) => c.kind === 'resistor')!;
    if (load.kind === 'resistor') load.parameters.ohms = 10;
    expect(new ElectricalNetwork(p).solve().findings.some((f) => f.code === 'supply-current')).toBe(
      true,
    );
  });
});

describe('synchronous Uno coupling', () => {
  it('tracks unknown port bits through ISR stack saves and rejects their use in comparisons', () => {
    const cpu = new CPU(new Uint16Array([0x930f, 0xe005, 0x910f, 0x7001, 0x3000]));
    const validity = new InputValidity();
    cpu.data[16] = 255;
    validity.mark(16, 254);
    for (let i = 0; i < 4; i++) {
      expect(validity.before(cpu)).toBe(true);
      avrInstruction(cpu);
    }
    expect(cpu.data[16]).toBe(1);
    expect(validity.before(cpu)).toBe(true);
    validity.mark(16, 254);
    expect(validity.before(cpu)).toBe(false);
  });
  it('rejects out-of-envelope USART modes rather than pretending they work', () => {
    const r = runner(newProject());
    r.uno!.cpu.writeData(0xc1, 0x18);
    expect(r.step()).toBe(true); // asynchronous UART is supported from Phase 6
    r.uno!.cpu.writeData(0xc1, 0x1c); // 9-bit characters
    expect(r.step()).toBe(false);
    expect(activeErrors(r).some((e) => e.code === 'uart-mode')).toBe(true);
  });
  it('runs the real bundled button firmware, using pull-ups and live switch feedback', () => {
    const p = electricalExample('Button and GPIO');
    const r = runner(p, parseHex(readFileSync('public/sketches/button.hex', 'utf8')));
    advance(r, 300000);
    expect(activeErrors(r)).toEqual([]);
    expect(r.reading.pins.PD2).toBeCloseTo(5);
    expect(r.reading.amps.led).toBe(0);
    r.button('button', true);
    advance(r, 1600000);
    expect(
      activeErrors(r),
      `PC ${r.uno!.cpu.pc.toString(16)}, opcode ${r.uno!.cpu.progMem[r.uno!.cpu.pc]!.toString(16)}`,
    ).toEqual([]);
    expect(r.reading.pins.PD2).toBeLessThan(0.001);
    expect(r.reading.amps.led).toBeGreaterThan(0.009);
    r.button('button', false);
    advance(r, 1600000);
    expect(activeErrors(r)).toEqual([]);
    expect(r.reading.amps.led).toBe(0);
  });
  it('samples the ADC at sample-and-hold time, latches it, and does not sample at display time', () => {
    const p = electricalExample('Potentiometer and ADC');
    if (p.program.kind !== 'hex') throw new Error('fixture');
    const r = runner(p, parseHex(p.program.hex));
    advance(r, 100);
    expect(r.adc).toBeNull();
    const pot = p.components.find((c) => c.kind === 'potentiometer')!;
    if (pot.kind !== 'potentiometer') throw new Error('fixture');
    pot.parameters.position = 0.75;
    r.interact(p, 2, 1);
    advance(r, 1700);
    expect(r.adc?.volts).toBeCloseTo(1.25);
    expect(r.adc?.value).toBe(256);
    pot.parameters.position = 0.25;
    r.interact(p, 3, 1);
    advance(r, 1450);
    expect(r.uno!.cpu.data[0x78]! | (r.uno!.cpu.data[0x79]! << 8)).toBe(256);
    advance(r, 2000);
    expect(r.adc?.value).toBe(768);
    expect(activeErrors(r)).toEqual([]);
  });
  it('rejects floating ADC channels and unsupported ADC modes explicitly', () => {
    const p = electricalExample('Potentiometer and ADC');
    if (p.program.kind !== 'hex') throw new Error('fixture');
    const image = parseHex(p.program.hex);
    p.wires = [];
    const r = runner(p, image);
    advance(r, 5000);
    expect(activeErrors(r).some((e) => e.code === 'adc-floating')).toBe(true);
    const valid = runner(electricalExample('Potentiometer and ADC'));
    valid.uno!.cpu.writeData(0x7c, 0); // external AREF
    expect(() => valid.uno!.cpu.writeData(0x7a, 0xc7)).toThrow();
    expect(activeErrors(valid).some((e) => e.code === 'adc-mode')).toBe(true);
  });
  it('averages PWM current separately from electrical feedback and retains trace overflow count', () => {
    const p = electricalExample('PWM LED'),
      r = runner(p);
    const cpu = r.uno!.cpu;
    cpu.writeData(0x2a, 64); // DDRD6
    cpu.writeData(0x47, 128); // OCR0A
    cpu.writeData(0x44, 0x83); // fast PWM OC0A non-inverting
    cpu.writeData(0x45, 1); // no prescale
    advance(r, 160000);
    expect(activeErrors(r)).toEqual([]);
    const snapshot = r.snapshot();
    expect(snapshot.brightness.led).toBeGreaterThan(0.2);
    expect(snapshot.brightness.led).toBeLessThan(0.3);
    expect(snapshot.droppedEdges).toBeGreaterThan(0);
    expect(snapshot.trace.length).toBe(512);
    expect(snapshot.trace.some((e) => e.pin === 'PD6' && e.level)).toBe(true);
  });
  it('preserves CPU time for rewiring and resolves faults without discarding their history', () => {
    const p = electricalExample('Powered LED'),
      r = runner(p);
    advance(r, 20);
    connect(p, 'uno-1/POWER.5', 'uno-1/POWER.6');
    r.configure(p, 2, 2, false);
    expect(r.cycle).toBe(20);
    expect(r.step()).toBe(false);
    p.wires.pop();
    r.configure(p, 3, 3, false);
    expect(r.cycle).toBe(20);
    expect(r.step()).toBe(true);
    expect(r.events.some((e) => e.code === 'supply-short' && e.resolved && e.revision === 2)).toBe(
      true,
    );
    r.configure(p, 4, 4, true, flash());
    expect(r.cycle).toBe(0);
  });
  it('keeps live potentiometer changes out of electrical revisions while saving them', () => {
    const storage = new Map<string, string>();
    const s = new CircuitSession({
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => {
        storage.set(k, v);
      },
    });
    s.edit((p) => Object.assign(p, electricalExample('Potentiometer and ADC')));
    const before = s.getSnapshot().electricalRevision;
    s.setRunning(true);
    s.edit((p) => {
      const c = p.components.find((c) => c.kind === 'potentiometer')!;
      if (c.kind === 'potentiometer') c.parameters.position = 0.1;
    });
    expect(s.getSnapshot().running).toBe(true);
    expect(s.getSnapshot().electricalRevision).toBe(before);
    s.undo();
    expect(s.getSnapshot().running).toBe(true);
    s.import(JSON.stringify(s.getSnapshot().project));
    expect(s.getSnapshot().running).toBe(false);
  });
});

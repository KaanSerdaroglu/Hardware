import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CircuitRunner } from '../../app/lib/circuit/electrical/runner';
import { electricalExample, type Example } from '../../app/lib/circuit/electrical/examples';
import { validateProject } from '../../app/lib/circuit/project';
import { makeComponent } from '../../app/lib/circuit/catalog';
import { parseHex } from '../../app/lib/sim/hex';
import type { CircuitProject } from '../../app/schemas/circuit';
import { CircuitLessonSchema } from '../../app/schemas/circuitLesson';
import { circuitLessons, evaluateCheck } from '../../app/lib/circuit/lessons';
import type { Snapshot } from '../../app/lib/circuit/electrical/types';

/** Plays a learner: the same edits, presses and runs the page offers, applied headlessly. */
class Learner {
  project!: CircuitProject;
  runner!: CircuitRunner;
  revision = 1;
  load(name: string) {
    this.project = electricalExample(name as Example);
    validateProject(this.project);
    const program = this.project.program;
    const flash =
      program.kind === 'bundled'
        ? parseHex(readFileSync(`public/sketches/${program.id}.hex`, 'utf8'))
        : program.kind === 'hex'
          ? parseHex(program.hex)
          : undefined;
    this.runner = new CircuitRunner(this.project);
    this.runner.configure(this.project, this.revision, this.revision, true, flash);
  }
  /** An electrical edit: pauses and keeps the CPU, as the page does. */
  edit(change: (p: CircuitProject) => void) {
    change(this.project);
    validateProject(this.project);
    this.revision++;
    this.runner.configure(this.project, this.revision, this.revision, false);
  }
  wire(from: string, to: string) {
    this.edit((p) => {
      const [a, b] = from.split('/'),
        [c, d] = to.split('/');
      p.wires.push({
        id: `learner-${p.wires.length}`,
        from: { component: a!, terminal: b! },
        to: { component: c!, terminal: d! },
        color: '#777777',
        bends: [],
      });
    });
  }
  unwire(component: string, terminal: string) {
    this.edit((p) => {
      p.wires = p.wires.filter(
        (w) =>
          !(
            (w.from.component === component && w.from.terminal === terminal) ||
            (w.to.component === component && w.to.terminal === terminal)
          ),
      );
    });
  }
  /** Runs for simulated milliseconds, taking display snapshots about every 33 ms. */
  run(ms: number, seen: (s: Snapshot) => void = () => undefined) {
    this.runner.start();
    const end = this.runner.cycle + ms * 16000;
    while (this.runner.running && this.runner.cycle < end) {
      const frame = Math.min(end, this.runner.cycle + 528_000);
      while (this.runner.cycle < frame) if (!this.runner.step()) break;
      seen(this.runner.snapshot());
    }
  }
}

/** The intended learner actions for each step, by lesson and step id. */
const SOLUTIONS: Record<string, Record<string, (l: Learner) => void>> = {
  'led-resistor': {
    swap: (l) => {
      l.unwire('led', 'anode');
      l.unwire('led', 'cathode');
      l.wire('series/b', 'led/anode');
      l.wire('led/cathode', 'uno-1/POWER.6');
    },
    ohm: (l) =>
      l.edit((p) => {
        const r = p.components.find((c) => c.id === 'series');
        if (r?.kind === 'resistor') r.parameters.ohms = 680;
      }),
  },
  'divider-adc': {
    pot: (l) => l.run(5),
    turn: (l) => {
      const pot = l.project.components.find((c) => c.id === 'pot');
      if (pot?.kind === 'potentiometer') pot.parameters.position = 0.25;
      l.runner.interact(l.project, l.revision, l.revision);
      l.run(5);
    },
  },
  'button-pull': {
    floating: (l) => l.run(1),
    'pull-down': (l) => {
      l.edit((p) => {
        const r = makeComponent('resistor', 'pull-down');
        if (r.kind === 'resistor') r.parameters.ohms = 10000;
        p.components.push(r);
      });
      l.wire('button/4', 'pull-down/a');
      l.wire('pull-down/b', 'uno-1/IOH.7');
      l.runner.start();
    },
    press: (l) => {
      l.runner.button('button', true);
      l.run(1);
    },
  },
  'pwm-brightness': { fade: (l) => l.run(1500), pulses: (l) => l.run(200) },
  'npn-switch': {
    weak: (l) => {
      l.run(5);
      l.runner.button('button', true);
      l.run(50);
    },
    fix: (l) =>
      l.edit((p) => {
        const r = p.components.find((c) => c.id === 'base-resistor');
        if (r?.kind === 'resistor') r.parameters.ohms = 2200;
      }),
  },
  'serial-wires': {
    swapped: (l) => l.run(100),
    cross: (l) => {
      l.unwire('terminal', 'TX');
      l.unwire('terminal', 'RX');
      l.wire('terminal/TX', 'uno-1/IOL.1');
      l.wire('terminal/RX', 'uno-1/IOL.2');
      l.run(100);
    },
    send: (l) => {
      l.runner.uartSend(
        'terminal',
        [...'hello\n'].map((c) => c.charCodeAt(0)),
      );
      l.run(40);
    },
    ground: (l) => l.run(10),
    share: (l) => {
      l.wire('terminal/GND', 'uno-1/POWER.6');
      l.run(100);
    },
  },
};

describe('Phase 7 circuit lessons', () => {
  it('ships six schema-valid lessons in order', () => {
    expect(circuitLessons.map((l) => l.id)).toEqual([
      'led-resistor',
      'divider-adc',
      'button-pull',
      'pwm-brightness',
      'npn-switch',
      'serial-wires',
    ]);
    for (const lesson of circuitLessons) expect(CircuitLessonSchema.parse(lesson)).toBeTruthy();
  });
  for (const lesson of circuitLessons)
    it(`${lesson.title}: every step's checks pass after the intended actions`, () => {
      const l = new Learner();
      for (const step of lesson.steps) {
        if (step.load) l.load(step.load);
        const latched = step.checks.map(() => false);
        const observe = (s: Snapshot) =>
          step.checks.forEach((c, i) => {
            if (evaluateCheck(c.check, l.project, s).pass) latched[i] = true;
          });
        const action = SOLUTIONS[lesson.id]?.[step.id];
        if (action) {
          const original = l.run.bind(l);
          l.run = (ms, seen) => original(ms, (s) => (observe(s), seen?.(s)));
          action(l);
          l.run = original;
        }
        observe(l.runner.snapshot());
        step.checks.forEach((c, i) =>
          expect(
            latched[i],
            `${lesson.id}/${step.id}: "${c.expect}" — observed ${evaluateCheck(c.check, l.project, l.runner.snapshot()).observed}`,
          ).toBe(true),
        );
      }
    });
  it('does not pass goal checks before the learner acts', () => {
    const l = new Learner();
    l.load('LED reversed');
    const swap = circuitLessons[0]!.steps[1]!.checks[0]!.check;
    expect(evaluateCheck(swap, l.project, l.runner.snapshot()).pass).toBe(false);
    l.load('UART TX/RX swapped');
    const cross = circuitLessons[5]!.steps[1]!.checks[0]!.check;
    expect(evaluateCheck(cross, l.project, l.runner.snapshot()).pass).toBe(false);
  });
});

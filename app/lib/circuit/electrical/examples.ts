import { makeComponent } from '../catalog';
import { newProject, PROGRAMS } from '../project';
import type { CircuitProject, ComponentKind } from '../../../schemas/circuit';

export const EXAMPLES = [
  'Powered LED',
  'LED reversed',
  'Voltage divider',
  'Button and GPIO',
  'Floating button input',
  'PWM LED',
  'Potentiometer and ADC',
  'NPN switch',
  'NPN weak base drive',
  'UART echo',
  'UART TX/RX swapped',
  'UART missing ground',
  'UART baud mismatch',
] as const;
export type Example = (typeof EXAMPLES)[number];
/** Small, auditable AVR program: repeated A0 conversions; result also remains in r25:r24. */
const ADC_WORDS = [
  0xe400, 0x9300, 0x007c, 0xe807, 0x9300, 0x007a, 0xec07, 0x9300, 0x007a, 0x9100, 0x007a, 0xfd06,
  0xcffc, 0x9180, 0x0078, 0x9190, 0x0079, 0xcff4,
];
/** D2 (no pull-up) copied to D13: sbi DDRB,5; loop: sbic PIND,2; rjmp on; cbi PORTB,5; rjmp loop; on: sbi PORTB,5; rjmp loop. */
const FOLLOW_WORDS = [0x9a25, 0x994a, 0xc002, 0x982d, 0xcffc, 0x9a2d, 0xcffa];
function hexOf(words: number[]) {
  const bytes = words.flatMap((w) => [w & 255, w >> 8]);
  const lines: string[] = [];
  for (let address = 0; address < bytes.length; address += 16) {
    const data = bytes.slice(address, address + 16);
    const record = [data.length, address >> 8, address & 255, 0, ...data];
    record.push(-record.reduce((a, b) => a + b, 0) & 255);
    lines.push(
      ':' +
        record
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase(),
    );
  }
  return lines.join('\n') + '\n:00000001FF\n';
}
export function electricalExample(name: Example): CircuitProject {
  const p = newProject();
  p.name = name;
  const add = (kind: ComponentKind, id: string, x: number, z: number) => {
    const c = makeComponent(kind, id);
    c.pose.x = x;
    c.pose.z = z;
    p.components.push(c);
    return c;
  };
  const wire = (a: string, b: string, color = '#b78627') => {
    const [component, terminal] = a.split('/'),
      [other, pin] = b.split('/');
    p.wires.push({
      id: `wire-${p.wires.length + 1}`,
      from: { component: component!, terminal: terminal! },
      to: { component: other!, terminal: pin! },
      color,
      bends: [],
    });
  };
  const program = (id: string) => {
    p.program = { kind: 'bundled', ...PROGRAMS.find((s) => s.id === id)! };
  };
  if (name === 'Floating button input') {
    // The button joins D2 to 5 V, but nothing pulls D2 low while it is released.
    const r = add('resistor', 'series', 10, 75);
    if (r.kind === 'resistor') r.parameters.ohms = 330;
    add('led', 'led', 40, 75);
    add('pushbutton', 'button', 70, 75);
    wire('uno-1/IOH.6', 'series/a');
    wire('series/b', 'led/anode');
    wire('led/cathode', 'uno-1/POWER.6', '#424a48');
    wire('uno-1/POWER.5', 'button/1', '#b8453a');
    wire('button/3', 'uno-1/IOL.3');
    p.program = {
      kind: 'hex',
      name: 'follow-d2.hex',
      hex: hexOf(FOLLOW_WORDS),
      source:
        '; Phase 7 generated AVR fixture, 16 MHz Uno: D13 follows D2 (D2 has no pull-up)\nsbi 0x04, 5 ; DDRB: D13 output\nloop: sbic 0x09, 2 ; skip if PIND2 is low\nrjmp on\ncbi 0x05, 5 ; D13 low\nrjmp loop\non: sbi 0x05, 5 ; D13 high\nrjmp loop\n',
    };
  } else if (name.startsWith('UART')) {
    // Bundled serial-hello: greets at 9600 baud, then echoes each line it receives.
    const terminal = add('uart', 'terminal', 40, 85);
    if (terminal.kind === 'uart' && name === 'UART baud mismatch') terminal.parameters.baud = 19200;
    const swapped = name === 'UART TX/RX swapped';
    wire('terminal/TX', swapped ? 'uno-1/IOL.2' : 'uno-1/IOL.1', '#2f6f9f');
    wire('terminal/RX', swapped ? 'uno-1/IOL.1' : 'uno-1/IOL.2', '#b78627');
    if (name !== 'UART missing ground') wire('terminal/GND', 'uno-1/POWER.6', '#424a48');
    program('serial-hello');
  } else if (name === 'NPN switch' || name === 'NPN weak base drive') {
    const base = add('resistor', 'base-resistor', 5, 75);
    base.label = 'Base resistor';
    if (base.kind === 'resistor') base.parameters.ohms = name === 'NPN switch' ? 2200 : 100000;
    const pull = add('resistor', 'base-pulldown', 30, 105);
    pull.label = 'Base pull-down';
    if (pull.kind === 'resistor') pull.parameters.ohms = 100000;
    add('junction', 'base-node', 30, 75).label = 'Base junction';
    add('npn', 'switch', 55, 75).label = 'NPN switch';
    add('junction', 'collector-node', 70, 95).label = 'Collector junction';
    add('resistor', 'load', 85, 75).label = 'Collector load';
    add('resistor', 'led-resistor', 85, 110).label = 'LED resistor';
    add('led', 'led', 60, 115);
    add('pushbutton', 'button', 0, 110);
    wire('uno-1/IOH.6', 'base-resistor/a');
    wire('base-resistor/b', 'base-node/node');
    wire('base-node/node', 'switch/base');
    wire('base-node/node', 'base-pulldown/a');
    wire('base-pulldown/b', 'uno-1/POWER.6', '#424a48');
    wire('switch/emitter', 'uno-1/POWER.7', '#424a48');
    wire('switch/collector', 'collector-node/node');
    wire('load/b', 'collector-node/node');
    wire('uno-1/POWER.5', 'load/a', '#b8453a');
    wire('uno-1/ICSP.2', 'led-resistor/a', '#b8453a');
    wire('led-resistor/b', 'led/anode');
    wire('led/cathode', 'collector-node/node');
    wire('uno-1/IOL.3', 'button/1');
    wire('button/3', 'uno-1/IOH.7', '#424a48');
    program('button');
  } else if (name === 'Potentiometer and ADC') {
    add('potentiometer', 'pot', 30, 75);
    wire('uno-1/POWER.5', 'pot/a', '#b8453a');
    wire('pot/b', 'uno-1/POWER.6', '#424a48');
    wire('pot/wiper', 'uno-1/AD.1');
    p.program = {
      kind: 'hex',
      name: 'phase4-adc.hex',
      hex: hexOf(ADC_WORDS),
      source:
        '; Phase 4 generated AVR fixture, 16 MHz Uno\n; r16 scratch; r25:r24 receives ADC result\nldi r16, 0x40\nsts 0x7c, r16 ; ADMUX: AVCC, A0\nldi r16, 0x87\nsts 0x7a, r16 ; enable ADC, prescaler 128\nloop: ldi r16, 0xc7\nsts 0x7a, r16 ; start conversion\nwait: lds r16, 0x7a\nsbrc r16, 6\nrjmp wait\nlds r24, 0x78\nlds r25, 0x79\nrjmp loop\n',
    };
  } else if (name === 'Voltage divider') {
    add('resistor', 'upper', 10, 75);
    add('resistor', 'lower', 40, 75);
    add('junction', 'tap', 25, 95);
    wire('uno-1/POWER.5', 'upper/a');
    wire('upper/b', 'tap/node');
    wire('tap/node', 'lower/a');
    wire('lower/b', 'uno-1/POWER.6', '#424a48');
    wire('tap/node', 'uno-1/AD.1');
  } else {
    const r = add('resistor', 'series', 10, 75);
    if (r.kind === 'resistor') r.parameters.ohms = 330;
    add('led', 'led', 40, 75);
    if (name === 'LED reversed') {
      wire('series/b', 'led/cathode');
      wire('led/anode', 'uno-1/POWER.6', '#424a48');
    } else {
      wire('series/b', 'led/anode');
      wire('led/cathode', 'uno-1/POWER.6', '#424a48');
    }
    if (name === 'Powered LED' || name === 'LED reversed')
      wire('uno-1/POWER.5', 'series/a', '#b8453a');
    else if (name === 'PWM LED') {
      wire('uno-1/IOL.7', 'series/a');
      program('fade');
    } else {
      wire('uno-1/IOH.6', 'series/a');
      program('button');
      add('pushbutton', 'button', 70, 75);
      wire('uno-1/IOL.3', 'button/1');
      wire('button/3', 'uno-1/POWER.7', '#424a48');
    }
  }
  return p;
}

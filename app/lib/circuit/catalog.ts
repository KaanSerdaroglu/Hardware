import { unoBoard } from '../board';
import type { CircuitComponent, ComponentKind, TerminalRef } from '../../schemas/circuit';

export const COMPONENT_NAMES: Record<ComponentKind, string> = {
  uno: 'Arduino Uno',
  breadboard: 'Virtual breadboard',
  resistor: 'Resistor',
  led: 'LED',
  pushbutton: 'Pushbutton',
  potentiometer: 'Potentiometer',
  diode: 'Diode',
  npn: 'NPN transistor',
  uart: 'UART terminal',
  junction: 'Junction',
};
export const COMPONENT_KINDS = Object.keys(COMPONENT_NAMES) as ComponentKind[];
export type Terminal = { id: string; label: string };

/** Version 1 virtual breadboard specification; not an imported manufacturer model. */
export const BREADBOARD_GROUPS: string[][] = [
  ...Array.from({ length: 30 }, (_, row) =>
    ['ABCDE', 'FGHIJ'].map((bank) => [...bank].map((letter) => `${letter}${row + 1}`)),
  ).flat(),
  ...['L+', 'L-', 'R+', 'R-'].map((rail) =>
    Array.from({ length: 25 }, (_, i) => `${rail}.${i + 1}`),
  ),
];
const breadboardTerminals = BREADBOARD_GROUPS.flat().map((id) => ({ id, label: id }));
const unoTerminals = [...unoBoard.pinById.values()].map((p) => ({
  id: p.id,
  label: `${p.label} (${p.id})`,
}));
const terminalsByKind: Record<ComponentKind, Terminal[]> = {
  uno: unoTerminals,
  breadboard: breadboardTerminals,
  resistor: [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
  ],
  led: [
    { id: 'anode', label: 'Anode' },
    { id: 'cathode', label: 'Cathode' },
  ],
  diode: [
    { id: 'anode', label: 'Anode' },
    { id: 'cathode', label: 'Cathode' },
  ],
  npn: [
    { id: 'base', label: 'Base' },
    { id: 'collector', label: 'Collector' },
    { id: 'emitter', label: 'Emitter' },
  ],
  potentiometer: [
    { id: 'a', label: 'A' },
    { id: 'wiper', label: 'Wiper' },
    { id: 'b', label: 'B' },
  ],
  pushbutton: ['1', '2', '3', '4'].map((id) => ({ id, label: id })),
  uart: ['TX', 'RX', 'GND'].map((id) => ({ id, label: id })),
  junction: [{ id: 'node', label: 'Junction' }],
};
export const terminalsOf = (component: CircuitComponent) => terminalsByKind[component.kind];
export const terminalKey = (ref: TerminalRef) => `${ref.component}/${ref.terminal}`;

/** Only fixed conductors are merged. Resistors, LEDs and active devices never become shorts. */
export function internalGroups(component: CircuitComponent): string[][] {
  if (component.kind === 'breadboard') return BREADBOARD_GROUPS;
  if (component.kind === 'pushbutton')
    return [
      ['1', '2'],
      ['3', '4'],
    ];
  if (component.kind !== 'uno') return [];
  const nets = new Map<string, string[]>();
  for (const pin of unoBoard.pinById.values()) {
    const group = pin.net ?? pin.id;
    nets.set(group, [...(nets.get(group) ?? []), pin.id]);
  }
  return [...nets.values()];
}

export function makeComponent(
  kind: ComponentKind,
  id: string,
  label = COMPONENT_NAMES[kind],
): CircuitComponent {
  const base = {
    id,
    label,
    definitionVersion: 1 as const,
    pose: { x: 0, z: 0, rotation: 0, parent: null },
  };
  switch (kind) {
    case 'resistor':
      return { ...base, kind, parameters: { ohms: 1000 } };
    case 'potentiometer':
      return { ...base, kind, parameters: { ohms: 10000, position: 0.5 } };
    case 'led':
      return { ...base, kind, parameters: { color: 'red' } };
    case 'uart':
      return { ...base, kind, parameters: { baud: 9600 } };
    default:
      return { ...base, kind, parameters: {} };
  }
}

export function endpointLabel(components: CircuitComponent[], ref: TerminalRef) {
  const component = components.find((c) => c.id === ref.component);
  return component
    ? `${component.label} · ${terminalsOf(component).find((t) => t.id === ref.terminal)?.label ?? ref.terminal}`
    : terminalKey(ref);
}

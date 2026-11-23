import type {
  CircuitComponent,
  CircuitProject,
  ComponentKind,
  TerminalRef,
} from '../../schemas/circuit';
import { unoBoard } from '../board';
import { localToBoard, toScene } from '../../components/board/three/coords';
import { heightOf } from '../../components/board/three/package-heights';
import { terminalsOf } from './catalog';
import { problem, ProjectError, validateProject, type ProjectIssue } from './project';

export type Point3 = [number, number, number];
export const PITCH = 2.54;
export const BREADBOARD_TOP = 8;
export const UNO_LIFT = 3.5;
export const INSERTABLE: ComponentKind[] = [
  'resistor',
  'led',
  'diode',
  'npn',
  'pushbutton',
  'potentiometer',
];
export const BODY_SIZE: Record<ComponentKind, Point3> = {
  uno: [72, 16, 56],
  breadboard: [50, 8, 84],
  resistor: [2.5, 5, 10.16],
  led: [5.5, 12, 5.5],
  diode: [1.75, 4, 7.62],
  npn: [4.83, 8, 5.08],
  pushbutton: [7.62, 5, 6],
  potentiometer: [9.53, 12, 9.53],
  uart: [26, 8, 20],
  junction: [4, 3, 4],
};
/** Formed-lead footprints for our generated v1 representations; not manufacturing CAD. */
const LEADS: Partial<Record<ComponentKind, Record<string, Point3>>> = {
  resistor: { a: [0, 0, -5.08], b: [0, 0, 5.08] },
  diode: { anode: [0, 0, -3.81], cathode: [0, 0, 3.81] },
  led: { anode: [0, 0, -1.27], cathode: [0, 0, 1.27] },
  npn: { emitter: [0, 0, -2.54], base: [0, 0, 0], collector: [0, 0, 2.54] },
  pushbutton: {
    '1': [-3.81, 0, -2.54],
    '2': [-3.81, 0, 2.54],
    '3': [3.81, 0, -2.54],
    '4': [3.81, 0, 2.54],
  },
  potentiometer: { a: [-2.54, 0, 0], wiper: [0, 0, 2.54], b: [2.54, 0, 0] },
  uart: { TX: [-8, 8.4, 8], RX: [0, 8.4, 8], GND: [8, 8.4, 8] },
  junction: { node: [0, 3, 0] },
};
const unoPoints = new Map<string, Point3>();
for (const pin of unoBoard.pinById.values()) {
  const part = unoBoard.partByRefdes.get(pin.refdes)!;
  const pad = part.pads.find((p) => p.name === pin.pad)!;
  const [bx, by] = localToBoard(part, pad.x, pad.y);
  const [x, z] = toScene(unoBoard, bx, by);
  unoPoints.set(pin.id, [x, UNO_LIFT + heightOf(part.package), z]);
}
export function localTerminal(c: CircuitComponent, terminal: string): Point3 {
  let point: Point3 | undefined;
  if (c.kind === 'uno') point = unoPoints.get(terminal);
  else if (c.kind === 'breadboard') {
    const row = /^([A-J])(\d+)$/.exec(terminal);
    const rail = /^([LR])([+-])\.(\d+)$/.exec(terminal);
    if (row && +row[2]! >= 1 && +row[2]! <= 30) {
      const col = row[1]!.charCodeAt(0) - 65;
      point = [
        (col < 5 ? col - 5.5 : col - 3.5) * PITCH,
        BREADBOARD_TOP,
        (+row[2]! - 15.5) * PITCH,
      ];
    } else if (rail && +rail[3]! >= 1 && +rail[3]! <= 25)
      point = [
        (rail[1] === 'L' ? -1 : 1) * (rail[2] === '+' ? 19.05 : 21.59),
        BREADBOARD_TOP,
        (+rail[3]! - 13) * PITCH,
      ];
  } else point = LEADS[c.kind]?.[terminal];
  if (!point) throw new Error(`No geometry for ${c.kind} terminal ${terminal}.`);
  return [...point];
}
export function worldPose(p: CircuitProject, c: CircuitComponent): CircuitComponent['pose'] {
  const parent = p.components.find((x) => x.id === c.pose.parent);
  if (!parent) return { ...c.pose };
  const a = (parent.pose.rotation * Math.PI) / 180;
  return {
    x: parent.pose.x + c.pose.x * Math.cos(a) - c.pose.z * Math.sin(a),
    z: parent.pose.z + c.pose.x * Math.sin(a) + c.pose.z * Math.cos(a),
    rotation: (parent.pose.rotation + c.pose.rotation) % 360,
    parent: null,
  };
}
export function worldPoint(p: CircuitProject, c: CircuitComponent, local: Point3): Point3 {
  const pose = worldPose(p, c),
    a = (pose.rotation * Math.PI) / 180;
  return [
    pose.x + local[0] * Math.cos(a) - local[2] * Math.sin(a),
    local[1] + (c.pose.parent ? BREADBOARD_TOP : 0),
    pose.z + local[0] * Math.sin(a) + local[2] * Math.cos(a),
  ];
}
export function terminalPoint(p: CircuitProject, ref: TerminalRef): Point3 {
  const c = p.components.find((c) => c.id === ref.component);
  if (!c) throw new Error(`Unknown component ${ref.component}.`);
  return worldPoint(p, c, localTerminal(c, ref.terminal));
}
export function wirePoints(p: CircuitProject, wire: CircuitProject['wires'][number]): Point3[] {
  const start = terminalPoint(p, wire.from),
    end = terminalPoint(p, wire.to);
  const y = Math.max(start[1], end[1]) + 6;
  return [
    start,
    [start[0], y, start[2]],
    ...wire.bends.map(({ x, z }): Point3 => [x, y, z]),
    [end[0], y, end[2]],
    end,
  ];
}
export function componentCorners(p: CircuitProject, c: CircuitComponent): Point3[] {
  const [w, h, d] = BODY_SIZE[c.kind];
  return [-1, 1].flatMap((sx) =>
    [-1, 1].flatMap((sz) => [0, h].map((y) => worldPoint(p, c, [(sx * w) / 2, y, (sz * d) / 2]))),
  );
}

/** All leads and the pose change together; no partial insertion can escape validation. */
export function snapToHole(
  p: CircuitProject,
  id: string,
  anchor: string,
  hole: TerminalRef,
  rotation: number,
): CircuitProject {
  const next = structuredClone(p),
    c = next.components.find((c) => c.id === id),
    board = next.components.find((c) => c.id === hole.component);
  if (!c || !INSERTABLE.includes(c.kind) || board?.kind !== 'breadboard')
    throw new ProjectError([
      problem(
        'snap-component',
        'Choose an insertable component and a breadboard.',
        'Use wires for Uno headers, the virtual UART instrument and junctions.',
      ),
    ]);
  const target = localTerminal(board, hole.terminal),
    offset = localTerminal(c, anchor),
    a = (rotation * Math.PI) / 180;
  c.pose = {
    x: target[0] - (offset[0] * Math.cos(a) - offset[2] * Math.sin(a)),
    z: target[2] - (offset[0] * Math.sin(a) + offset[2] * Math.cos(a)),
    rotation,
    parent: board.id,
  };
  const holes = terminalsOf(board).map((t) => ({ id: t.id, point: localTerminal(board, t.id) }));
  const old = next.insertions.filter((i) => i.lead.component === id);
  next.insertions = next.insertions.filter((i) => i.lead.component !== id);
  for (const t of terminalsOf(c)) {
    const local = localTerminal(c, t.id);
    const x = c.pose.x + local[0] * Math.cos(a) - local[2] * Math.sin(a),
      z = c.pose.z + local[0] * Math.sin(a) + local[2] * Math.cos(a);
    const match = holes.find((h) => Math.hypot(h.point[0] - x, h.point[2] - z) < 0.05);
    if (!match)
      throw new ProjectError([
        problem(
          'snap-fit',
          `${c.label}: ${t.label} does not align with a breadboard hole.`,
          'Choose another anchor hole or quarter-turn. All leads must fit; a pushbutton can straddle the center gap.',
          [c.id, board.id],
        ),
      ]);
    next.insertions.push({
      id: old.find((i) => i.lead.terminal === t.id)?.id ?? `insert-${crypto.randomUUID()}`,
      lead: { component: c.id, terminal: t.id },
      hole: { component: board.id, terminal: match.id },
    });
  }
  return validateProject(next);
}

/** Preserve old phase-2 logical bindings, but never imply that misaligned leads physically fit. */
export function placementIssues(p: CircuitProject): ProjectIssue[] {
  const issues: ProjectIssue[] = [];
  for (const c of p.components.filter((c) => c.pose.parent)) {
    const insertions = p.insertions.filter((i) => i.lead.component === c.id);
    if (
      insertions.length !== terminalsOf(c).length ||
      insertions.some((i) => {
        const a = terminalPoint(p, i.lead),
          b = terminalPoint(p, i.hole);
        return Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.05;
      })
    )
      issues.push(
        problem(
          'placement-mismatch',
          `${c.label} has incomplete or misaligned lead bindings.`,
          'Use Preview insertion to align all leads, or unplug the existing bindings. Gold dashed guides show logical bindings, not physically fitted legs.',
          [c.id],
        ),
      );
  }
  return issues;
}

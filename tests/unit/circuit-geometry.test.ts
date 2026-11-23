import { describe, expect, it } from 'vitest';
import { COMPONENT_KINDS, makeComponent, terminalsOf } from '../../app/lib/circuit/catalog';
import {
  BREADBOARD_TOP,
  localTerminal,
  placementIssues,
  snapToHole,
  terminalPoint,
  wirePoints,
  worldPose,
} from '../../app/lib/circuit/geometry';
import {
  compileNets,
  exportProject,
  importProject,
  newProject,
} from '../../app/lib/circuit/project';
import { CircuitSession } from '../../app/lib/circuit/session';

const hole = (terminal: string) => ({ component: 'breadboard-1', terminal });
const fixture = () => {
  const p = newProject();
  p.components.push(makeComponent('resistor', 'r'));
  return p;
};
const store = () => {
  let value: string | null = null;
  return {
    getItem: () => value,
    setItem: (_key: string, text: string) => {
      value = text;
    },
  };
};
describe('circuit assembly geometry', () => {
  it('has a finite named position for every terminal of every supported component', () => {
    for (const kind of COMPONENT_KINDS) {
      const c = makeComponent(kind, kind);
      for (const terminal of terminalsOf(c))
        expect(localTerminal(c, terminal.id).every(Number.isFinite), `${kind}/${terminal.id}`).toBe(
          true,
        );
    }
    expect(() => localTerminal(makeComponent('breadboard', 'bb'), 'A31')).toThrow();
  });
  it('preserves the virtual breadboard specification, gap, rows and rail spacing', () => {
    const bb = makeComponent('breadboard', 'bb');
    const a = localTerminal(bb, 'A1'),
      b = localTerminal(bb, 'B1'),
      a2 = localTerminal(bb, 'A2');
    expect(b[0] - a[0]).toBeCloseTo(2.54);
    expect(a2[2] - a[2]).toBeCloseTo(2.54);
    expect(localTerminal(bb, 'F1')[0] - localTerminal(bb, 'E1')[0]).toBeCloseTo(7.62);
    expect(a[1]).toBe(BREADBOARD_TOP);
    expect(localTerminal(bb, 'L+.1')[0]).toBeLessThan(a[0]);
    expect(localTerminal(bb, 'R-.25')[0]).toBeGreaterThan(localTerminal(bb, 'J30')[0]);
  });
  it('snaps all leads atomically and leaves the source project untouched', () => {
    const p = fixture(),
      original = structuredClone(p);
    const next = snapToHole(p, 'r', 'a', hole('A1'), 0);
    expect(p).toEqual(original);
    expect(next.insertions.map((i) => i.hole.terminal)).toEqual(['A1', 'A5']);
    expect(placementIssues(next)).toEqual([]);
    expect(terminalPoint(next, { component: 'r', terminal: 'a' })).toEqual(
      terminalPoint(next, hole('A1')),
    );
    expect(terminalPoint(next, { component: 'r', terminal: 'b' })[2]).toBeCloseTo(
      terminalPoint(next, hole('A5'))[2],
    );
    expect(importProject(exportProject(next))).toEqual(next);
  });
  it('snaps a four-lead button across the center gap without confusing its fixed pairs', () => {
    const p = newProject();
    p.components.push(makeComponent('pushbutton', 'button'));
    const next = snapToHole(p, 'button', '1', hole('E5'), 0);
    expect(next.insertions.map((i) => i.hole.terminal)).toEqual(['E5', 'E7', 'F5', 'F7']);
    const nets = compileNets(next);
    const netOf = (terminal: string) =>
      nets.find((n) =>
        n.terminals.some((t) => t.component === 'button' && t.terminal === terminal),
      )!.id;
    expect(netOf('1')).toBe(netOf('2'));
    expect(netOf('1')).not.toBe(netOf('3'));
  });
  it('handles quarter turns and arbitrary parent rotation with exact lead attachment', () => {
    const p = fixture();
    p.components[1]!.pose = { x: -240, z: 130, rotation: 37, parent: null };
    const next = snapToHole(p, 'r', 'a', hole('A8'), 270);
    expect(next.insertions.map((i) => i.hole.terminal)).toEqual(['A8', 'E8']);
    for (const i of next.insertions) {
      const a = terminalPoint(next, i.lead),
        b = terminalPoint(next, i.hole);
      a.forEach((value, axis) => expect(value).toBeCloseTo(b[axis]!));
    }
    expect(worldPose(next, next.components[2]!).rotation).toBe(307);
  });
  it('rejects off-board, occupied-hole and unsupported-component placements without partial changes', () => {
    const p = fixture();
    expect(() => snapToHole(p, 'r', 'a', hole('A29'), 0)).toThrow(/does not align/);
    expect(p.insertions).toHaveLength(0);
    expect(() => snapToHole(p, 'uno-1', 'IOH.1', hole('A1'), 0)).toThrow(/insertable/);
    p.components.push(makeComponent('junction', 'j'));
    p.wires.push({
      id: 'w',
      from: hole('A5'),
      to: { component: 'j', terminal: 'node' },
      color: '#ffffff',
      bends: [],
    });
    expect(() => snapToHole(p, 'r', 'a', hole('A1'), 0)).toThrow(/occupied/);
    expect(p.insertions).toHaveLength(0);
  });
  it('preserves insertion identity when explicitly repositioning an inserted component', () => {
    const p = snapToHole(fixture(), 'r', 'a', hole('A1'), 0);
    const next = snapToHole(p, 'r', 'a', hole('B10'), 0);
    expect(next.insertions.map((i) => i.id)).toEqual(p.insertions.map((i) => i.id));
    expect(next.insertions.map((i) => i.hole.terminal)).toEqual(['B10', 'B14']);
  });
  it('reports legacy misalignment and partial insertion without deleting bindings', () => {
    const p = fixture();
    p.components[2]!.pose.parent = 'breadboard-1';
    p.insertions.push({ id: 'i', lead: { component: 'r', terminal: 'a' }, hole: hole('A1') });
    const before = structuredClone(p);
    expect(placementIssues(p)[0]).toMatchObject({ code: 'placement-mismatch', affected: ['r'] });
    expect(p).toEqual(before);
    expect(placementIssues(snapToHole(p, 'r', 'a', hole('A1'), 0))).toEqual([]);
  });
  it('keeps wire ends attached while moving/rotating an assembly, and bends stay in world space', () => {
    const p = snapToHole(fixture(), 'r', 'a', hole('A1'), 0);
    p.components.push(makeComponent('junction', 'j'));
    p.wires.push({
      id: 'w',
      from: hole('B1'),
      to: { component: 'j', terminal: 'node' },
      color: '#334455',
      bends: [{ x: 50, z: 55 }],
    });
    const original = compileNets(p),
      before = wirePoints(p, p.wires[0]!);
    p.components[1]!.pose = { x: -40, z: 30, rotation: 90, parent: null };
    const after = wirePoints(p, p.wires[0]!);
    expect(after[0]).not.toEqual(before[0]);
    expect(after.at(-1)).toEqual(before.at(-1));
    expect(after[2]![0]).toBe(50);
    expect(after[2]![2]).toBe(55);
    expect(after[0]).toEqual(terminalPoint(p, hole('B1')));
    expect(compileNets(p)).toEqual(original);
    expect(placementIssues(p)).toEqual([]);
  });
  it('applies a snap as one undoable electrical edit and rejects stale previews', () => {
    const session = new CircuitSession(store());
    session.import(exportProject(fixture()));
    const before = structuredClone(session.getSnapshot()),
      next = snapToHole(before.project, 'r', 'a', hole('A1'), 0);
    expect(session.applyPreview(next, before.revision)).toBe(true);
    expect(session.getSnapshot().electricalRevision).toBe(before.electricalRevision + 1);
    session.undo();
    expect(session.getSnapshot().project).toEqual(before.project);
    session.redo();
    expect(session.getSnapshot().project).toEqual(next);
    const current = structuredClone(session.getSnapshot().project);
    expect(session.applyPreview(next, before.revision)).toBe(false);
    expect(session.getSnapshot().project).toEqual(current);
    expect(session.getSnapshot().diagnostics.at(-1)!.code).toBe('stale-placement');
  });
});

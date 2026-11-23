import { describe, expect, it, vi } from 'vitest';
import type { CircuitProject, TerminalRef } from '../../app/schemas/circuit';
import {
  BREADBOARD_GROUPS,
  makeComponent,
  terminalKey,
  terminalsOf,
} from '../../app/lib/circuit/catalog';
import {
  compileNets,
  exportProject,
  importProject,
  newProject,
  PROGRAMS,
  validateProject,
} from '../../app/lib/circuit/project';
import {
  CircuitSession,
  STORAGE_KEY,
  worldPose,
  type ProjectStorage,
} from '../../app/lib/circuit/session';

const ref = (component: string, terminal: string): TerminalRef => ({ component, terminal });
const hole = (terminal: string) => ref('breadboard-1', terminal);
const net = (p: CircuitProject, terminal: TerminalRef) =>
  compileNets(p).find((n) => n.terminals.some((t) => terminalKey(t) === terminalKey(terminal)))!;
function memory(initial: string | null = null) {
  let value = initial;
  return {
    getItem: vi.fn(() => value),
    setItem: vi.fn((_key: string, text: string) => {
      value = text;
    }),
    overwrite: (text: string) => {
      value = text;
    },
  };
}
function fixture() {
  const p = newProject();
  p.components.push(makeComponent('resistor', 'r1'), makeComponent('uart', 'uart1'));
  return p;
}

describe('circuit project validation and nets', () => {
  it('round trips parameters, stable IDs, routes, mounts, and an included program exactly', () => {
    const p = fixture();
    p.components[2]!.pose = { x: 20, z: -3, rotation: 45, parent: 'breadboard-1' };
    p.insertions.push({ id: 'insert1', lead: ref('r1', 'a'), hole: hole('A1') });
    p.wires.push({
      id: 'wire1',
      from: hole('B1'),
      to: ref('uart1', 'RX'),
      color: '#123456',
      bends: [
        { x: -10, z: 2 },
        { x: 4, z: 9 },
      ],
    });
    p.program = {
      kind: 'hex',
      name: 'test.hex',
      hex: ':020000000000FE\n:00000001FF\n',
      source: 'void setup() {}\nvoid loop() {}\n',
    };
    expect(importProject(exportProject(p))).toEqual(p);
    const storage = memory(exportProject(p));
    const session = new CircuitSession(storage);
    expect(session.getSnapshot().project).toEqual(p);
    expect(session.getSnapshot().running).toBe(false);
  });
  it('defines each virtual hole exactly once, with separate strips, gap and rails', () => {
    const p = newProject();
    expect(BREADBOARD_GROUPS.flat()).toHaveLength(400);
    expect(new Set(BREADBOARD_GROUPS.flat()).size).toBe(400);
    expect(net(p, hole('A1')).terminals).toEqual(
      'ABCDE'.split('').map((letter) => hole(`${letter}1`)),
    );
    expect(net(p, hole('F1')).id).not.toBe(net(p, hole('A1')).id);
    expect(net(p, hole('A2')).id).not.toBe(net(p, hole('A1')).id);
    expect(net(p, hole('L+.1')).terminals).toHaveLength(25);
    expect(net(p, hole('L+.1')).id).not.toBe(net(p, hole('L-.1')).id);
    expect(net(p, hole('L+.1')).id).not.toBe(net(p, hole('R+.1')).id);
  });
  it('joins fixed Uno ground copper and button contacts, but never shorts component behavior', () => {
    const p = fixture();
    p.components.push(
      makeComponent('led', 'led'),
      makeComponent('pushbutton', 'button'),
      makeComponent('npn', 'npn'),
    );
    const grounds = terminalsOf(p.components[0]!).filter((t) => t.label.startsWith('GND'));
    expect(grounds.length).toBeGreaterThan(1);
    expect(new Set(grounds.map((t) => net(p, ref('uno-1', t.id)).id)).size).toBe(1);
    expect(net(p, ref('r1', 'a')).id).not.toBe(net(p, ref('r1', 'b')).id);
    expect(net(p, ref('led', 'anode')).id).not.toBe(net(p, ref('led', 'cathode')).id);
    expect(net(p, ref('npn', 'base')).id).not.toBe(net(p, ref('npn', 'emitter')).id);
    expect(net(p, ref('button', '1')).id).toBe(net(p, ref('button', '2')).id);
    expect(net(p, ref('button', '1')).id).not.toBe(net(p, ref('button', '3')).id);
  });
  it('compiles transitive wires and insertions independently of layout or wire crossings', () => {
    const p = fixture();
    p.components[2]!.pose.parent = 'breadboard-1';
    p.insertions.push({ id: 'i1', lead: ref('r1', 'a'), hole: hole('A1') });
    p.wires.push({
      id: 'w1',
      from: hole('B1'),
      to: ref('uart1', 'RX'),
      color: '#ffffff',
      bends: [{ x: 0, z: 0 }],
    });
    p.wires.push({
      id: 'w2',
      from: hole('A2'),
      to: ref('uart1', 'TX'),
      color: '#ffffff',
      bends: [{ x: 0, z: 0 }],
    });
    validateProject(p);
    expect(net(p, ref('r1', 'a')).id).toBe(net(p, ref('uart1', 'RX')).id);
    expect(net(p, ref('uart1', 'TX')).id).not.toBe(net(p, ref('uart1', 'RX')).id);
    const before = compileNets(p);
    p.components[1]!.pose = { x: -300, z: 90, rotation: 120, parent: null };
    p.wires[0]!.bends = [{ x: 19, z: 25 }];
    expect(compileNets(p)).toEqual(before);
  });
  it.each([
    [
      'version',
      (p: Record<string, unknown>) => {
        p.schemaVersion = 99;
      },
    ],
    [
      'unknown field',
      (p: Record<string, unknown>) => {
        p.extra = true;
      },
    ],
    [
      'unknown component',
      (p: Record<string, unknown>) => {
        (p.components as { kind: string }[])[0]!.kind = 'magic';
      },
    ],
    [
      'component version',
      (p: Record<string, unknown>) => {
        (p.components as { definitionVersion: number }[])[0]!.definitionVersion = 2;
      },
    ],
  ])('rejects %s without partial imports', (_label, mutate) => {
    const p = newProject();
    mutate(p);
    expect(() => importProject(JSON.stringify(p))).toThrow();
  });
  it('rejects duplicate identities, invalid mounts and multiple Unos', () => {
    const p = fixture();
    p.components[2]!.id = 'uno-1';
    expect(() => validateProject(p)).toThrow(/identifier/);
    const q = fixture();
    q.components[2]!.pose.parent = 'breadboard-1';
    expect(() => validateProject(q)).toThrow(/placement/);
    const r = fixture();
    r.components.push(makeComponent('uno', 'uno2'));
    expect(() => validateProject(r)).toThrow(/exactly one/);
  });
  it('fails promptly for unknown connection endpoints even at the compiler boundary', () => {
    const p = fixture();
    p.wires.push({
      id: 'w',
      from: hole('A1'),
      to: ref('missing', 'pin'),
      color: '#ffffff',
      bends: [],
    });
    expect(() => validateProject(p)).toThrow(/unknown terminal/);
    expect(() => compileNets(p)).toThrow(/Unknown terminal/);
  });
  it('verifies program references and HEX contents, not merely their filenames', () => {
    const p = fixture();
    p.program = { kind: 'bundled', ...PROGRAMS[0]! };
    expect(validateProject(p)).toEqual(p);
    p.program.sha256 = '0'.repeat(64);
    expect(() => validateProject(p)).toThrow(/checksum/);
    p.program = { kind: 'hex', name: 'bad.hex', hex: ':00000001FF' };
    expect(() => validateProject(p)).toThrow(/no program data/);
    p.program.hex = ':02000000000000\n:00000001FF';
    expect(() => validateProject(p)).toThrow(/checksum/);
    p.program.hex = ':020000000000FE\n:0100000100FE';
    expect(() => validateProject(p)).toThrow(/malformed control/);
  });
});

describe('circuit editing and persistence', () => {
  it('rejects double occupancy atomically; permits branches through explicit junctions', () => {
    const session = new CircuitSession(memory(exportProject(fixture())));
    expect(session.insert(ref('r1', 'a'), hole('A1'))).toBe(true);
    const before = session.getSnapshot().project;
    expect(session.connect(ref('uart1', 'RX'), hole('A1'))).toBe(false);
    expect(session.getSnapshot().project).toEqual(before);
    expect(session.getSnapshot().diagnostics.at(-1)).toMatchObject({
      code: 'occupied-terminal',
      resolved: false,
    });
    session.edit((p) => {
      p.components.push(makeComponent('junction', 'j'));
    });
    expect(session.connect(ref('uart1', 'RX'), ref('j', 'node'))).toBe(true);
    expect(session.connect(ref('uart1', 'TX'), ref('j', 'node'))).toBe(true);
  });
  it('moves a breadboard assembly without rewiring and preserves world pose when unplugged', () => {
    const session = new CircuitSession(memory(exportProject(fixture())));
    session.move('r1', { x: 110, z: 0, rotation: 30 });
    session.insert(ref('r1', 'a'), hole('A1'));
    const before = session.getSnapshot(),
      nets = compileNets(before.project);
    expect(before.project.components[2]!.pose.x).toBe(10);
    session.move('breadboard-1', { x: 200, z: 50, rotation: 90 });
    const after = session.getSnapshot(),
      resistor = after.project.components[2]!;
    expect(compileNets(after.project)).toEqual(nets);
    expect(after.electricalRevision).toBe(before.electricalRevision);
    expect(worldPose(after.project, resistor)).toEqual({
      x: 200,
      z: 60,
      rotation: 120,
      parent: null,
    });
    expect(session.move('r1', { x: 1, z: 2, rotation: 3 })).toBe(false);
    session.unplug(after.project.insertions[0]!.id);
    expect(session.getSnapshot().project.components[2]!.pose).toEqual({
      x: 200,
      z: 60,
      rotation: 120,
      parent: null,
    });
  });
  it('rejects mounting across boards and cascades deletion without deleting attached parts', () => {
    const session = new CircuitSession(memory(exportProject(fixture())));
    session.edit((p) => {
      p.components.push(makeComponent('breadboard', 'bb2'));
    });
    session.insert(ref('r1', 'a'), hole('A1'));
    expect(session.insert(ref('r1', 'b'), ref('bb2', 'A1'))).toBe(false);
    session.connect(hole('B1'), ref('uart1', 'RX'));
    session.remove('breadboard-1');
    const p = session.getSnapshot().project;
    expect(p.wires).toHaveLength(0);
    expect(p.insertions).toHaveLength(0);
    expect(p.components.find((c) => c.id === 'r1')!.pose.parent).toBeNull();
    expect(session.remove('uno-1')).toBe(false);
    session.undo();
    expect(session.getSnapshot().project.insertions).toHaveLength(1);
  });
  it('pauses electrical edits before publication but keeps layout edits running', () => {
    const pause = vi.fn();
    const session = new CircuitSession(memory(exportProject(fixture())), pause);
    session.setRunning(true);
    session.move('uno-1', { x: 70, z: 80, rotation: 90 });
    expect(session.getSnapshot().running).toBe(true);
    expect(pause).not.toHaveBeenCalled();
    const oldRevision = session.getSnapshot().electricalRevision;
    pause.mockImplementation(() =>
      expect(session.getSnapshot().electricalRevision).toBe(oldRevision),
    );
    session.connect(hole('A1'), ref('uart1', 'RX'));
    expect(pause).toHaveBeenCalledOnce();
    expect(session.getSnapshot().running).toBe(false);
  });
  it('undo/redo restores exact contents with increasing revisions and invalidates redo on edits', () => {
    const storage = memory(exportProject(fixture())),
      session = new CircuitSession(storage);
    const original = session.getSnapshot().project;
    session.connect(hole('A1'), ref('uart1', 'RX'));
    const edited = session.getSnapshot().project;
    session.undo();
    expect(session.getSnapshot().project).toEqual(original);
    session.redo();
    expect(session.getSnapshot().project).toEqual(edited);
    expect(session.getSnapshot().electricalRevision).toBe(3);
    expect(importProject(storage.getItem()!)).toEqual(edited);
    session.undo();
    session.add('led');
    expect(session.getSnapshot().canRedo).toBe(false);
  });
  it('keeps labels separate from electrical and layout revisions', () => {
    const session = new CircuitSession(memory());
    session.edit((p) => {
      p.name = 'Renamed';
      p.components[0]!.label = 'My Uno';
    });
    expect(session.getSnapshot()).toMatchObject({
      revision: 1,
      electricalRevision: 0,
      layoutRevision: 0,
    });
  });
  it('retains the last 50 edits', () => {
    const session = new CircuitSession(memory());
    for (let i = 1; i <= 55; i++) session.move('uno-1', { x: i, z: 0, rotation: 0 });
    for (let i = 0; i < 55; i++) session.undo();
    expect(session.getSnapshot().project.components[0]!.pose.x).toBe(5);
    expect(session.getSnapshot().canUndo).toBe(false);
  });
  it('preserves project, stored data and history after a bad import', () => {
    const storage = memory(),
      session = new CircuitSession(storage);
    session.add('resistor');
    const before = session.getSnapshot(),
      stored = storage.getItem();
    expect(session.import('{broken')).toBe(false);
    expect(session.getSnapshot().project).toEqual(before.project);
    expect(storage.getItem()).toBe(stored);
    expect(session.getSnapshot().canUndo).toBe(true);
    expect(
      session.getSnapshot().diagnostics.some((d) => d.code === 'invalid-json' && !d.resolved),
    ).toBe(true);
    session.undo();
    expect(session.getSnapshot().project.components).toHaveLength(2);
  });
  it('protects corrupt saved data until replacement is explicitly requested', () => {
    const storage = memory('{corrupt'),
      session = new CircuitSession(storage);
    session.add('led');
    expect(storage.getItem()).toBe('{corrupt');
    expect(session.savedCopy()).toBe('{corrupt');
    expect(session.getSnapshot().saveStatus).toBe('blocked');
    session.replaceSavedCopy();
    expect(session.getSnapshot().saveStatus).toBe('saved');
    expect(importProject(storage.getItem()!)).toEqual(session.getSnapshot().project);
    expect(session.getSnapshot().diagnostics.filter((d) => !d.resolved)).toHaveLength(0);
  });
  it('retains edits on quota failures and resolves the visible storage error after retry', () => {
    const storage = memory(),
      session = new CircuitSession(storage);
    storage.setItem.mockImplementationOnce(() => {
      throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
    });
    session.add('resistor');
    expect(session.getSnapshot().saveStatus).toBe('error');
    expect(session.getSnapshot().project.components).toHaveLength(3);
    expect(session.getSnapshot().diagnostics.at(-1)!.hint).toMatch(/Export/);
    session.retrySave();
    expect(session.getSnapshot().saveStatus).toBe('saved');
    expect(session.getSnapshot().diagnostics.at(-1)!.resolved).toBe(true);
  });
  it('opens a recoverable draft when storage access is denied', () => {
    const storage: ProjectStorage = {
      getItem: () => {
        throw new Error('Storage denied');
      },
      setItem: vi.fn(),
    };
    const session = new CircuitSession(storage);
    session.add('resistor');
    expect(session.getSnapshot().saveStatus).toBe('blocked');
    expect(() => exportProject(session.getSnapshot().project)).not.toThrow();
    expect(storage.setItem).not.toHaveBeenCalled();
  });
  it('does not overwrite another tab and allows recovery of both versions', () => {
    const storage = memory(),
      session = new CircuitSession(storage);
    session.add('resistor');
    const other = exportProject(newProject());
    storage.overwrite(other);
    session.add('led');
    expect(session.getSnapshot().saveStatus).toBe('blocked');
    expect(session.savedCopy()).toBe(other);
    expect(session.getSnapshot().diagnostics.at(-1)!.message).toMatch(/Another tab/);
    session.replaceSavedCopy();
    expect(importProject(storage.getItem()!).components).toHaveLength(4);
    expect(storage.setItem).toHaveBeenLastCalledWith(
      STORAGE_KEY,
      exportProject(session.getSnapshot().project),
    );
  });
  it('always imports stopped, including when the imported project is identical', () => {
    const session = new CircuitSession(memory());
    session.setRunning(true);
    session.import(exportProject(session.getSnapshot().project));
    expect(session.getSnapshot().running).toBe(false);
    expect(session.getSnapshot().saveStatus).toBe('saved');
  });
});

import manifest from '../../../content/sketches/manifest.json';
import { CircuitProjectSchema, type CircuitProject, type TerminalRef } from '../../schemas/circuit';
import { hexDataBytes, parseHex } from '../sim/hex';
import { endpointLabel, internalGroups, makeComponent, terminalKey, terminalsOf } from './catalog';

export const PROJECT_MAX_BYTES = 1_000_000;
export const PROGRAMS = manifest.sketches.map((s) => ({ id: s.id, sha256: s.sha256 }));
export type ProjectIssue = { code: string; message: string; hint: string; affected: string[] };
export class ProjectError extends Error {
  constructor(readonly issues: ProjectIssue[]) {
    super(issues.map((i) => i.message).join(' '));
  }
}
export const problem = (
  code: string,
  message: string,
  hint: string,
  affected: string[] = [],
): ProjectIssue => ({ code, message, hint, affected });

export function newProject(): CircuitProject {
  const board = makeComponent('breadboard', 'breadboard-1');
  board.pose.x = 100;
  return {
    format: 'hardware-explorer-circuit',
    schemaVersion: 1,
    id: `project-${crypto.randomUUID()}`,
    name: 'Untitled circuit',
    components: [makeComponent('uno', 'uno-1'), board],
    wires: [],
    insertions: [],
    program: { kind: 'none' },
  };
}

/** Structural validation blocks unsupported imports, never silently strips fields or repairs wires. */
export function validateProject(input: unknown): CircuitProject {
  const parsed = CircuitProjectSchema.safeParse(input);
  if (!parsed.success)
    throw new ProjectError(
      parsed.error.issues
        .slice(0, 12)
        .map((i) =>
          problem(
            'project-format',
            `${i.path.join('.') || 'Project'}: ${i.message}`,
            'Use a supported version 1 project and keep all required fields. Unknown fields and versions are not discarded.',
          ),
        ),
    );
  const p = parsed.data;
  const issues: ProjectIssue[] = [];
  const components = new Map(p.components.map((c) => [c.id, c]));
  const allIds = [...p.components, ...p.wires, ...p.insertions].map((x) => x.id);
  if (new Set(allIds).size !== allIds.length)
    issues.push(
      problem(
        'duplicate-id',
        'Two project objects have the same identifier.',
        'Give each component, wire and insertion a unique identifier.',
      ),
    );
  if (p.components.filter((c) => c.kind === 'uno').length !== 1)
    issues.push(
      problem(
        'board-count',
        'This project must contain exactly one Arduino Uno.',
        'Keep one Uno; multiple programmable boards are not supported yet.',
      ),
    );
  const hasTerminal = (ref: TerminalRef) => {
    const c = components.get(ref.component);
    const valid = c && terminalsOf(c).some((t) => t.id === ref.terminal);
    if (!valid)
      issues.push(
        problem(
          'missing-terminal',
          `Connection refers to an unknown terminal: ${terminalKey(ref)}.`,
          'Choose a terminal that exists on a supported component.',
          [ref.component],
        ),
      );
    return !!valid;
  };
  const used = new Map<string, string>();
  const occupy = (ref: TerminalRef, owner: string) => {
    if (!hasTerminal(ref)) return;
    if (components.get(ref.component)?.kind === 'junction') return;
    const key = terminalKey(ref);
    if (used.has(key))
      issues.push(
        problem(
          'occupied-terminal',
          `${endpointLabel(p.components, ref)} is already occupied.`,
          'Disconnect the existing lead or wire, or use another connected breadboard hole or a junction.',
          [ref.component],
        ),
      );
    else used.set(key, owner);
  };
  for (const wire of p.wires) {
    if (terminalKey(wire.from) === terminalKey(wire.to))
      issues.push(
        problem(
          'self-wire',
          'A wire cannot connect a terminal to itself.',
          'Choose two different terminals.',
          [wire.id],
        ),
      );
    occupy(wire.from, wire.id);
    occupy(wire.to, wire.id);
  }
  const mounts = new Map<string, Set<string>>();
  for (const insertion of p.insertions) {
    occupy(insertion.lead, insertion.id);
    occupy(insertion.hole, insertion.id);
    const lead = components.get(insertion.lead.component);
    if (
      !lead ||
      ['uno', 'breadboard', 'uart', 'junction'].includes(lead.kind) ||
      components.get(insertion.hole.component)?.kind !== 'breadboard'
    )
      issues.push(
        problem(
          'invalid-insertion',
          'An insertion must join a component lead to a breadboard hole.',
          'Use a wire for the Uno and UART terminal; insert only supported component leads.',
        ),
      );
    const boards = mounts.get(insertion.lead.component) ?? new Set<string>();
    boards.add(insertion.hole.component);
    mounts.set(insertion.lead.component, boards);
  }
  for (const c of p.components) {
    const boards = mounts.get(c.id);
    if (
      (boards?.size ?? 0) > 1 ||
      (boards?.size ? !boards.has(c.pose.parent ?? '') : c.pose.parent !== null)
    )
      issues.push(
        problem(
          'invalid-mount',
          `${c.label} has inconsistent breadboard placement.`,
          'Keep inserted leads on one breadboard and preserve the matching parent placement.',
          [c.id],
        ),
      );
    if (
      c.pose.parent !== null &&
      (components.get(c.pose.parent)?.kind !== 'breadboard' ||
        c.id === c.pose.parent ||
        c.kind === 'breadboard')
    )
      issues.push(
        problem(
          'invalid-parent',
          `${c.label} has an invalid placement parent.`,
          'Only inserted components can be placed relative to a breadboard.',
          [c.id],
        ),
      );
  }
  const program = p.program;
  if (
    program.kind === 'bundled' &&
    !PROGRAMS.some((s) => s.id === program.id && s.sha256 === program.sha256)
  )
    issues.push(
      problem(
        'program-version',
        'The bundled program reference is unknown or its checksum has changed.',
        'Select an available bundled program, or import a project containing its HEX image.',
      ),
    );
  if (p.program.kind === 'hex') {
    try {
      parseHex(p.program.hex);
      for (const raw of p.program.hex.split(/\r?\n/).filter((line) => line.trim())) {
        const line = raw.trim(),
          type = parseInt(line.slice(7, 9), 16),
          count = parseInt(line.slice(1, 3), 16);
        const lengths: Record<number, number> = { 1: 0, 2: 2, 3: 4, 4: 2, 5: 4 };
        if (type !== 0 && (count !== lengths[type] || line.slice(3, 7) !== '0000'))
          throw new Error('The HEX file has a malformed control record.');
      }
      if (!hexDataBytes(p.program.hex)) throw new Error('The HEX file has no program data.');
    } catch (e) {
      issues.push(
        problem(
          'invalid-program',
          e instanceof Error ? e.message : 'Invalid HEX program.',
          'Attach a valid Arduino Uno HEX program that fits in 32 KB.',
        ),
      );
    }
  }
  if (issues.length) throw new ProjectError(issues);
  return p;
}

export function importProject(text: string): CircuitProject {
  if (new TextEncoder().encode(text).byteLength > PROJECT_MAX_BYTES)
    throw new ProjectError([
      problem(
        'file-too-large',
        'The project exceeds the 1 MB import limit.',
        'Choose a smaller project; no objects were imported.',
      ),
    ]);
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw new ProjectError([
      problem(
        'invalid-json',
        'The project file is not valid JSON.',
        'Choose an exported circuit project. Your current project has been kept.',
      ),
    ]);
  }
  return validateProject(input);
}
export function exportProject(p: CircuitProject): string {
  const text = `${JSON.stringify(validateProject(p), null, 2)}\n`;
  if (new TextEncoder().encode(text).byteLength > PROJECT_MAX_BYTES)
    throw new ProjectError([
      problem(
        'file-too-large',
        'This project exceeds the 1 MB storage limit.',
        'Remove some objects or shorten included program source before saving.',
      ),
    ]);
  return text;
}

export type Net = { id: string; terminals: TerminalRef[]; externallyConnected: boolean };
/** Compile only fixed copper, breadboard contacts, explicit wires and insertions. */
export function compileNets(p: CircuitProject): Net[] {
  const refs = p.components.flatMap((c) =>
    terminalsOf(c).map((t) => ({ component: c.id, terminal: t.id })),
  );
  const parents = new Map(refs.map((r) => [terminalKey(r), terminalKey(r)]));
  const find = (id: string): string => {
    if (!parents.has(id))
      throw new ProjectError([
        problem(
          'missing-terminal',
          `Unknown terminal: ${id}.`,
          'Repair the connection before compiling it.',
        ),
      ]);
    let root = id;
    while (parents.get(root) !== root) root = parents.get(root)!;
    while (parents.get(id) !== root) {
      const next = parents.get(id)!;
      parents.set(id, root);
      id = next;
    }
    return root;
  };
  const join = (a: TerminalRef, b: TerminalRef) => {
    const x = find(terminalKey(a)),
      y = find(terminalKey(b));
    if (x !== y) parents.set(x < y ? y : x, x < y ? x : y);
  };
  for (const c of p.components)
    for (const group of internalGroups(c))
      for (const terminal of group.slice(1))
        join({ component: c.id, terminal: group[0]! }, { component: c.id, terminal });
  const external = new Set<string>();
  for (const wire of p.wires) {
    join(wire.from, wire.to);
    external.add(terminalKey(wire.from));
  }
  for (const insertion of p.insertions) {
    join(insertion.lead, insertion.hole);
    external.add(terminalKey(insertion.lead));
  }
  const groups = new Map<string, TerminalRef[]>();
  for (const ref of refs) {
    const root = find(terminalKey(ref));
    groups.set(root, [...(groups.get(root) ?? []), ref]);
  }
  const connected = new Set([...external].map(find));
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([root, terminals]) => ({
      id: `net:${root}`,
      terminals: terminals.sort((a, b) => terminalKey(a).localeCompare(terminalKey(b))),
      externallyConnected: connected.has(root),
    }));
}

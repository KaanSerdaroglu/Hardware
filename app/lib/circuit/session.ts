import type {
  CircuitComponent,
  CircuitProgram,
  CircuitProject,
  ComponentKind,
  TerminalRef,
} from '../../schemas/circuit';
import { makeComponent } from './catalog';
import { worldPose } from './geometry';
export { worldPose } from './geometry';
import {
  exportProject,
  importProject,
  newProject,
  problem,
  ProjectError,
  validateProject,
  type ProjectIssue,
} from './project';

export const STORAGE_KEY = 'hardware-explorer:circuit:v1';
export type ProjectStorage = Pick<Storage, 'getItem' | 'setItem'>;
export type Diagnostic = ProjectIssue & {
  scope: 'edit' | 'storage';
  resolved: boolean;
  revision: number;
};
type Snapshot = {
  project: CircuitProject;
  revision: number;
  electricalRevision: number;
  layoutRevision: number;
  running: boolean;
  canUndo: boolean;
  canRedo: boolean;
  saveStatus: 'unsaved' | 'saved' | 'error' | 'blocked';
  diagnostics: Diagnostic[];
};
const electrical = (p: CircuitProject) =>
  JSON.stringify({
    components: p.components.map(({ id, kind, definitionVersion, parameters }) => ({
      id,
      kind,
      definitionVersion,
      parameters:
        kind === 'potentiometer' ? { ohms: (parameters as { ohms: number }).ohms } : parameters,
    })),
    wires: p.wires.map(({ id, from, to }) => ({ id, from, to })),
    insertions: p.insertions,
    program: p.program,
  });
const layout = (p: CircuitProject) =>
  JSON.stringify({
    components: p.components.map(({ id, pose }) => ({ id, pose })),
    wires: p.wires.map(({ id, color, bends }) => ({ id, color, bends })),
  });
const uid = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;

/** Coordinates of inserted parts are relative to their breadboard, with one parent level. */
function mount(p: CircuitProject, c: CircuitComponent, board: CircuitComponent) {
  const world = worldPose(p, c),
    angle = (-board.pose.rotation * Math.PI) / 180;
  const x = world.x - board.pose.x,
    z = world.z - board.pose.z;
  c.pose = {
    x: x * Math.cos(angle) - z * Math.sin(angle),
    z: x * Math.sin(angle) + z * Math.cos(angle),
    rotation: (world.rotation - board.pose.rotation + 360) % 360,
    parent: board.id,
  };
}

/** Transaction boundary shared by the form editor and future 3D controls. */
export class CircuitSession {
  private state: Snapshot;
  private listeners = new Set<() => void>();
  private past: CircuitProject[] = [];
  private future: CircuitProject[] = [];
  private lastStored: string | null = null;
  private blocked = false;
  constructor(
    private storage: ProjectStorage,
    private pause: (restore?: boolean) => void = () => {},
  ) {
    this.state = {
      project: newProject(),
      revision: 0,
      electricalRevision: 0,
      layoutRevision: 0,
      running: false,
      canUndo: false,
      canRedo: false,
      saveStatus: 'unsaved',
      diagnostics: [],
    };
    try {
      this.lastStored = storage.getItem(STORAGE_KEY);
      if (this.lastStored !== null) {
        this.state.project = importProject(this.lastStored);
        this.state.saveStatus = 'saved';
      }
    } catch (e) {
      this.blocked = true;
      this.state.saveStatus = 'blocked';
      this.record(
        e,
        'storage',
        'The saved project could not be opened. Export this draft before explicitly replacing the saved copy.',
      );
    }
  }
  getSnapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private publish() {
    this.state = { ...this.state, canUndo: this.past.length > 0, canRedo: this.future.length > 0 };
    this.listeners.forEach((fn) => fn());
  }
  private resolve(scope: Diagnostic['scope']) {
    this.state.diagnostics = this.state.diagnostics.map((d) =>
      d.scope === scope ? { ...d, resolved: true } : d,
    );
  }
  private record(error: unknown, scope: Diagnostic['scope'], hint?: string) {
    const issues =
      error instanceof ProjectError
        ? error.issues
        : [
            problem(
              scope === 'storage' ? 'storage-failed' : 'action-failed',
              error instanceof Error ? error.message : 'The operation failed.',
              hint ?? 'Check the selected objects and try again. Your project has been kept.',
            ),
          ];
    const entries = [...this.state.diagnostics];
    for (const issue of issues) {
      const diagnostic = {
        ...issue,
        ...(hint ? { hint } : {}),
        scope,
        resolved: false,
        revision: this.state.revision,
      };
      const index = entries.findIndex(
        (d) => d.scope === scope && d.code === issue.code && d.message === issue.message,
      );
      if (index < 0) entries.push(diagnostic);
      else entries[index] = diagnostic;
    }
    // Active issues are never discarded. Keep the most recent 50 resolved events.
    this.state.diagnostics = [
      ...entries.filter((d) => d.resolved).slice(-50),
      ...entries.filter((d) => !d.resolved),
    ];
  }
  report(error: unknown) {
    this.record(error, 'edit');
    this.publish();
  }
  private save() {
    if (this.blocked) {
      this.state.saveStatus = 'blocked';
      return;
    }
    try {
      if (this.storage.getItem(STORAGE_KEY) !== this.lastStored) {
        this.blocked = true;
        throw new Error(
          'Another tab changed the saved project. Autosave has stopped to protect both copies.',
        );
      }
      const text = exportProject(this.state.project);
      this.storage.setItem(STORAGE_KEY, text);
      this.lastStored = text;
      this.state.saveStatus = 'saved';
      this.resolve('storage');
    } catch (e) {
      this.state.saveStatus = this.blocked ? 'blocked' : 'error';
      this.record(
        e,
        'storage',
        'Your draft remains in this tab. Export it for safekeeping; retry saving, or explicitly replace the saved copy if autosave is blocked.',
      );
    }
  }
  retrySave() {
    this.save();
    this.publish();
  }
  replaceSavedCopy() {
    try {
      this.lastStored = this.storage.getItem(STORAGE_KEY);
      this.blocked = false;
      this.save();
    } catch (e) {
      this.record(
        e,
        'storage',
        'Browser storage is unavailable. Export your project to keep a copy.',
      );
    }
    this.publish();
  }
  /** Recovery export preserves unreadable/other-tab data without parsing it. */
  savedCopy(): string | null {
    return this.storage.getItem(STORAGE_KEY);
  }
  private install(next: CircuitProject, forcePause = false) {
    const electricalChange = electrical(this.state.project) !== electrical(next);
    const layoutChange = layout(this.state.project) !== layout(next);
    if (electricalChange || forcePause) this.pause(forcePause);
    this.state = {
      ...this.state,
      project: next,
      revision: this.state.revision + 1,
      electricalRevision: this.state.electricalRevision + Number(electricalChange),
      layoutRevision: this.state.layoutRevision + Number(layoutChange),
      running: electricalChange || forcePause ? false : this.state.running,
    };
    this.resolve('edit');
    this.save();
    this.publish();
  }
  edit(change: (draft: CircuitProject) => void, forcePause = false): boolean {
    try {
      const draft = structuredClone(this.state.project);
      change(draft);
      const next = validateProject(draft);
      exportProject(next); // Enforce the same size ceiling for edits, saves and imports.
      if (JSON.stringify(next) === JSON.stringify(this.state.project)) {
        if (forcePause) {
          this.pause(true);
          this.state.running = false;
          this.save();
        }
        this.resolve('edit');
        this.publish();
        return true;
      }
      this.past = [...this.past.slice(-49), this.state.project];
      this.future = [];
      this.install(next, forcePause);
      return true;
    } catch (e) {
      this.report(e);
      return false;
    }
  }
  import(text: string): boolean {
    try {
      const next = importProject(text);
      return this.edit((p) => Object.assign(p, next), true);
    } catch (e) {
      this.report(e);
      return false;
    }
  }
  new() {
    this.edit((p) => Object.assign(p, newProject()), true);
  }
  undo() {
    const next = this.past.pop();
    if (!next) return;
    this.future.push(this.state.project);
    this.install(next);
  }
  redo() {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.state.project);
    this.install(next);
  }
  /** Coordinator status; this is not a project edit and never changes revisions. */
  setRunning(running: boolean) {
    if (this.state.running === running) return;
    this.state.running = running;
    this.publish();
  }
  add(kind: ComponentKind) {
    return this.edit((p) => {
      const count = p.components.length - 2;
      p.components.push(
        makeComponent(
          kind,
          uid(kind),
          `${makeComponent(kind, 'label').label} ${p.components.filter((c) => c.kind === kind).length + 1}`,
        ),
      );
      p.components.at(-1)!.pose = {
        x: (count % 6) * 30,
        z: 70 + Math.floor(count / 6) * 30,
        rotation: 0,
        parent: null,
      };
    });
  }
  applyPreview(project: CircuitProject, expectedRevision: number) {
    if (expectedRevision !== this.state.revision) {
      this.report(
        new ProjectError([
          problem(
            'stale-placement',
            'The project changed after this preview was made.',
            'Preview the placement again. Your newer edits have been kept.',
          ),
        ]),
      );
      return false;
    }
    return this.edit((p) => Object.assign(p, project));
  }
  remove(id: string) {
    return this.edit((p) => {
      const c = p.components.find((c) => c.id === id);
      if (!c) throw new Error('The selected component no longer exists.');
      if (c.kind === 'uno')
        throw new ProjectError([
          problem(
            'board-required',
            'The Uno cannot be removed from this project.',
            'Keep one Uno, or start a new project.',
          ),
        ]);
      for (const child of p.components.filter((c) => c.pose.parent === id))
        child.pose = worldPose(p, child);
      p.components = p.components.filter((c) => c.id !== id);
      p.wires = p.wires.filter((w) => w.from.component !== id && w.to.component !== id);
      p.insertions = p.insertions.filter((i) => i.lead.component !== id && i.hole.component !== id);
    });
  }
  connect(from: TerminalRef, to: TerminalRef) {
    return this.edit((p) => {
      p.wires.push({ id: uid('wire'), from, to, color: '#c08a12', bends: [] });
    });
  }
  disconnect(id: string) {
    this.edit((p) => {
      p.wires = p.wires.filter((w) => w.id !== id);
    });
  }
  insert(lead: TerminalRef, hole: TerminalRef) {
    return this.edit((p) => {
      const c = p.components.find((c) => c.id === lead.component),
        board = p.components.find((c) => c.id === hole.component);
      if (!c || !board) throw new Error('Select an existing component and breadboard.');
      if (!c.pose.parent) mount(p, c, board);
      p.insertions.push({ id: uid('insertion'), lead, hole });
    });
  }
  unplug(id: string) {
    this.edit((p) => {
      const insertion = p.insertions.find((i) => i.id === id);
      p.insertions = p.insertions.filter((i) => i.id !== id);
      const c = p.components.find((c) => c.id === insertion?.lead.component);
      if (c && !p.insertions.some((i) => i.lead.component === c.id)) c.pose = worldPose(p, c);
    });
  }
  move(id: string, pose: Pick<CircuitComponent['pose'], 'x' | 'z' | 'rotation'>) {
    return this.edit((p) => {
      const c = p.components.find((c) => c.id === id);
      if (!c) throw new Error('The component no longer exists.');
      if (c.pose.parent)
        throw new ProjectError([
          problem(
            'mounted-component',
            `${c.label} is inserted in a breadboard.`,
            'Move its breadboard, or unplug all of its leads before moving it independently.',
            [id],
          ),
        ]);
      c.pose = { ...pose, parent: null };
    });
  }
  setProgram(program: CircuitProgram) {
    this.edit((p) => {
      p.program = program;
    });
  }
}

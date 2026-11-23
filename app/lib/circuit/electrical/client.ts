import type { CircuitProject } from '../../../schemas/circuit';
import { sketchById } from '../../sketches';
import { parseHex } from '../../sim/hex';
import type { CircuitSession } from '../session';
import type { Command, Snapshot } from './types';

type State = { snapshot: Snapshot | null; loading: boolean; error: string | null };
export class CircuitClient {
  private worker: Worker | null = null;
  private state: State = { snapshot: null, loading: true, error: null };
  private listeners = new Set<() => void>();
  private generation = 0;
  private lastElectrical = -1;
  private lastProgram = '';
  private installedProgram = '';
  private lastPositions = '';
  private restore = false;
  private session?: CircuitSession;
  private abort?: AbortController;
  private workerFailed = false;
  private timeout?: ReturnType<typeof setTimeout>;
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(state: State) {
    this.state = state;
    this.listeners.forEach((fn) => fn());
  }
  private send(command: Command) {
    this.worker?.postMessage(command);
  }
  pause = (restore = false) => {
    this.restore ||= restore;
    this.send({ type: 'pause', generation: ++this.generation });
    if (this.state.snapshot)
      this.publish({ ...this.state, snapshot: { ...this.state.snapshot, running: false } });
  };
  connect(session: CircuitSession) {
    this.session = session;
    this.lastElectrical = -1;
    this.lastProgram = '';
    this.lastPositions = '';
    this.installedProgram = '';
    this.openWorker();
    const unsubscribe = session.subscribe(() => this.sync());
    this.sync();
    return () => {
      unsubscribe();
      this.abort?.abort();
      clearTimeout(this.timeout);
      this.generation++;
      this.worker?.terminate();
      this.worker = null;
      session.setRunning(false);
    };
  }
  private openWorker() {
    try {
      this.workerFailed = false;
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (
        e: MessageEvent<
          | { type: 'snapshot'; snapshot: Snapshot }
          | { type: 'failure'; message: string; generation: number }
        >,
      ) => {
        if (e.data.type === 'failure') {
          if (e.data.generation === this.generation) this.failure(e.data.message);
          return;
        }
        const snapshot = e.data.snapshot;
        if (snapshot.generation !== this.generation) return;
        clearTimeout(this.timeout);
        this.publish({ snapshot, loading: false, error: null });
        this.session?.setRunning(snapshot.running);
      };
      this.worker.onerror = (e) => {
        e.preventDefault();
        this.workerFailed = true;
        this.failure(e.message || 'The simulation worker failed.');
      };
      this.worker.onmessageerror = () => {
        this.workerFailed = true;
        this.failure('The simulation worker sent an unreadable response.');
      };
    } catch (e) {
      this.workerFailed = true;
      this.failure(e instanceof Error ? e.message : String(e));
    }
  }
  private failure(message: string) {
    clearTimeout(this.timeout);
    this.generation++;
    this.abort?.abort();
    this.send({ type: 'pause' });
    this.publish({
      snapshot: null,
      loading: false,
      error: `${message} Simulation is stopped. Your project is kept; use Reset simulation to retry.`,
    });
    this.session?.setRunning(false);
  }
  private sync() {
    if (!this.session || !this.worker) return;
    const state = this.session.getSnapshot(),
      project = state.project;
    const program = JSON.stringify(project.program);
    const positions = JSON.stringify(
      project.components
        .filter((c) => c.kind === 'potentiometer')
        .map((c) => [c.id, c.parameters.position]),
    );
    const reset = this.restore || this.lastProgram !== program;
    if (state.electricalRevision !== this.lastElectrical || reset) {
      this.restore = false;
      this.lastElectrical = state.electricalRevision;
      this.lastProgram = program;
      this.lastPositions = positions;
      void this.configure(project, state.revision, reset);
    } else if (positions !== this.lastPositions) {
      this.lastPositions = positions;
      if (this.state.loading) void this.configure(project, state.revision, false);
      else
        this.send({
          type: 'interact',
          project,
          generation: ++this.generation,
          revision: state.revision,
        });
    }
  }
  private async configure(project: CircuitProject, revision: number, reset: boolean) {
    reset ||= this.installedProgram !== JSON.stringify(project.program);
    const generation = ++this.generation;
    this.abort?.abort();
    this.abort = new AbortController();
    this.send({ type: 'pause' });
    this.publish({ snapshot: null, loading: true, error: null });
    clearTimeout(this.timeout);
    this.timeout = setTimeout(() => {
      if (generation !== this.generation) return;
      this.abort?.abort();
      this.workerFailed = true;
      this.failure('Loading or circuit checking did not respond within 15 seconds.');
    }, 15000);
    try {
      let flash: Uint8Array | undefined;
      if (reset && project.program.kind === 'hex') flash = parseHex(project.program.hex);
      if (reset && project.program.kind === 'bundled') {
        const url = sketchById.get(project.program.id)?.hexUrl;
        if (!url) throw new Error('The selected program image is unavailable.');
        const response = await fetch(url, { signal: this.abort.signal });
        if (!response.ok)
          throw new Error(`Program image could not be loaded (${response.status}).`);
        const bytes = await response.arrayBuffer();
        const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('');
        if (hash !== project.program.sha256)
          throw new Error(
            'Program integrity check failed; the stored hash does not match this image.',
          );
        flash = parseHex(new TextDecoder().decode(bytes));
      }
      if (generation !== this.generation) return;
      this.installedProgram = JSON.stringify(project.program);
      this.send({ type: 'configure', project, revision, generation, reset, flash });
    } catch (e) {
      if (generation === this.generation) this.failure(e instanceof Error ? e.message : String(e));
    }
  }
  reset() {
    if (this.workerFailed || !this.worker) {
      this.worker?.terminate();
      this.worker = null;
      this.installedProgram = '';
      this.openWorker();
    }
    this.restore = true;
    this.sync();
  }
  run(speed: number) {
    if (!this.state.loading && !this.state.error) this.send({ type: 'run', speed });
  }
  stop() {
    this.pause();
    this.session?.setRunning(false);
  }
  step(cycles: number) {
    if (!this.state.loading && !this.state.error) this.send({ type: 'step', cycles });
  }
  button(id: string, pressed: boolean) {
    this.send({ type: 'button', id, pressed });
  }
  /** Queues bytes on a terminal's TX line; they travel through the wired circuit only. */
  uartSend(id: string, bytes: number[]) {
    if (!this.state.loading && !this.state.error) this.send({ type: 'uart-send', id, bytes });
  }
  uartClear(id: string) {
    this.send({ type: 'uart-clear', id });
  }
}

import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CircuitClient } from '../../app/lib/circuit/electrical/client';
import { CircuitSession } from '../../app/lib/circuit/session';
import { CircuitRunner } from '../../app/lib/circuit/electrical/runner';
import { electricalExample } from '../../app/lib/circuit/electrical/examples';
import type { Command, Snapshot } from '../../app/lib/circuit/electrical/types';

class WorkerStub {
  static instances: WorkerStub[] = [];
  commands: Command[] = [];
  onmessage?: (event: { data: unknown }) => void;
  onerror?: (event: { preventDefault(): void; message: string }) => void;
  onmessageerror?: () => void;
  terminated = false;
  constructor() {
    WorkerStub.instances.push(this);
  }
  postMessage(command: Command) {
    this.commands.push(command);
  }
  terminate() {
    this.terminated = true;
  }
  lastConfig() {
    return this.commands.filter((m) => m.type === 'configure').at(-1)!;
  }
  acknowledge(running = false) {
    const c = this.lastConfig(),
      r = new CircuitRunner(c.project);
    r.configure(c.project, c.revision, c.generation, c.reset, c.flash);
    const snapshot = { ...r.snapshot(), running };
    this.emit(snapshot);
    return snapshot;
  }
  emit(snapshot: Snapshot) {
    this.onmessage?.({ data: { type: 'snapshot', snapshot } });
  }
}
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
  vi.useRealTimers();
  WorkerStub.instances = [];
});
function setup() {
  vi.stubGlobal('Worker', WorkerStub);
  vi.stubGlobal('crypto', webcrypto);
  const storage = new Map<string, string>(),
    client = new CircuitClient();
  const session = new CircuitSession(
    {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => {
        storage.set(k, v);
      },
    },
    client.pause,
  );
  cleanups.push(client.connect(session));
  const worker = WorkerStub.instances.at(-1)!;
  worker.acknowledge();
  return { session, client, worker };
}

describe('circuit coordinator lifecycle', () => {
  it('does not reconfigure for movement, keeps pot interaction live, and resets identical imports', () => {
    const { client, session, worker } = setup();
    session.edit((p) => Object.assign(p, electricalExample('Potentiometer and ADC')), true);
    worker.acknowledge(true);
    const count = worker.commands.length;
    session.move('uno-1', { x: 30, z: 20, rotation: 90 });
    expect(worker.commands.length).toBe(count);
    expect(session.getSnapshot().running).toBe(true);
    session.edit((p) => {
      const c = p.components.find((c) => c.kind === 'potentiometer')!;
      if (c.kind === 'potentiometer') c.parameters.position = 0.2;
    });
    expect(worker.commands.at(-1)?.type).toBe('interact');
    expect(session.getSnapshot().running).toBe(true);
    session.import(JSON.stringify(session.getSnapshot().project));
    expect(worker.lastConfig().reset).toBe(true);
    worker.acknowledge();
    expect(client.getSnapshot().snapshot?.cycle).toBe(0);
    expect(session.getSnapshot().running).toBe(false);
  });
  it('rejects stale frames and retains worker errors until a deliberate retry', () => {
    const { client, session, worker } = setup();
    const old = worker.acknowledge(true);
    session.add('resistor');
    worker.emit(old);
    expect(client.getSnapshot().snapshot).toBeNull();
    const current = worker.acknowledge();
    worker.onmessage?.({
      data: {
        type: 'failure',
        generation: current.generation,
        message: 'numerical adapter failed',
      },
    });
    expect(client.getSnapshot().error).toContain('numerical adapter failed');
    worker.emit(current);
    expect(client.getSnapshot().error).toContain('numerical adapter failed');
    client.reset();
    worker.acknowledge();
    expect(client.getSnapshot().error).toBeNull();
  });
  it('recreates a crashed worker on Reset and surfaces a missing response', async () => {
    vi.useFakeTimers();
    const { client, worker } = setup();
    worker.onerror?.({ preventDefault() {}, message: 'worker crashed' });
    client.reset();
    expect(worker.terminated).toBe(true);
    const replacement = WorkerStub.instances.at(-1)!;
    expect(replacement).not.toBe(worker);
    await vi.advanceTimersByTimeAsync(15000);
    expect(client.getSnapshot().error).toContain('did not respond');
    replacement.acknowledge();
    expect(client.getSnapshot().error).toContain('did not respond');
  });
  it('verifies program bytes and keeps a pending program reset through an intervening edit', async () => {
    const pending: ((response: Response) => void)[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolve) => pending.push(resolve))),
    );
    const { client, session, worker } = setup();
    session.edit((p) => Object.assign(p, electricalExample('Button and GPIO')), true);
    session.add('junction');
    expect(pending).toHaveLength(2);
    const bytes = readFileSync('public/sketches/button.hex');
    pending[0]!(new Response(bytes));
    pending[1]!(new Response(bytes));
    await vi.waitFor(() =>
      expect(worker.lastConfig().project.components.some((c) => c.kind === 'junction')).toBe(true),
    );
    expect(worker.lastConfig().reset).toBe(true);
    expect(worker.lastConfig().flash?.length).toBe(32768);
    worker.acknowledge();
    expect(client.getSnapshot().error).toBeNull();
    client.reset();
    pending[2]!(new Response('bad image'));
    await vi.waitFor(() => expect(client.getSnapshot().error).toContain('integrity check failed'));
  });
});

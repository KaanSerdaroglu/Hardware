import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CircuitRunner, TRANSCRIPT_CHARS } from '../../app/lib/circuit/electrical/runner';
import { electricalExample } from '../../app/lib/circuit/electrical/examples';
import { parseHex } from '../../app/lib/sim/hex';

/**
 * Phase 7 resource budget: a long, busy run stays within every display/history cap, and its
 * pending-event queue and snapshots stay small. Host time is a gross-regression bound only.
 */
describe('Phase 7 circuit resource budget', () => {
  it('keeps transcript, trace, history, queue and snapshot bounded over a long serial run', () => {
    const p = electricalExample('UART echo');
    const r = new CircuitRunner(p);
    r.configure(p, 1, 1, true, parseHex(readFileSync('public/sketches/serial-hello.hex', 'utf8')));
    const started = performance.now();
    let largest = 0;
    // 3 simulated seconds of continuous echo traffic, with a snapshot per 33 ms display frame.
    for (let frame = 0; frame < 90; frame++) {
      if (frame % 3 === 0)
        r.uartSend(
          'terminal',
          [...'0123456789\n'].map((c) => c.charCodeAt(0)),
        );
      const end = r.cycle + 528_000;
      while (r.cycle < end) if (!r.step()) throw new Error('the echo circuit stopped');
      largest = Math.max(largest, JSON.stringify(r.snapshot()).length);
    }
    const snap = r.snapshot();
    const chars = snap.uart.terminals.terminal!.transcript.reduce((n, e) => n + e.text.length, 0);
    expect(chars).toBeLessThanOrEqual(TRANSCRIPT_CHARS);
    expect(snap.uart.terminals.terminal!.received).toBeGreaterThan(500);
    expect(snap.trace.length).toBeLessThanOrEqual(512);
    expect(snap.droppedEdges).toBeGreaterThan(0);
    expect(snap.events.filter((e) => e.resolved).length).toBeLessThanOrEqual(100);
    expect((r as unknown as { queue: { size: number } }).queue.size).toBeLessThan(64);
    expect(largest).toBeLessThan(64 * 1024);
    // Gross-regression bound only (about 3 s on the development container).
    expect(performance.now() - started).toBeLessThan(30_000);
  });
});

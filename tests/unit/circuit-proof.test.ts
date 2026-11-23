// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { electricalCases, integrationCases, uartCases } from '../../tools/circuit/cases';
import { solve, type Circuit, type Device } from '../../tools/circuit/solver';
import { runUnoProof } from '../../tools/circuit/uno-proof';
import { decode8n1, encode8n1 } from '../../tools/circuit/uart';

describe('Phase 1 circuit reference and fault cases', () => {
  for (const c of [...electricalCases(), ...uartCases(), ...integrationCases()]) {
    it(c.title, () => {
      expect(
        c.checks.filter((check) => !check.passed),
        JSON.stringify(c),
      ).toEqual([]);
      for (const d of c.diagnostics) {
        expect(d.observation.length).toBeGreaterThan(10);
        expect(d.hint.length).toBeGreaterThan(10);
      }
    });
  }

  it('matches divider equations across resistor ratios and component order', () => {
    for (const upper of [1, 100, 10000, 1e7])
      for (const lower of [1, 470, 10000, 1e7]) {
        const circuit: Circuit = {
          sources: [{ id: 's', node: 'v', volts: 5 }],
          devices: [
            { kind: 'resistor', id: 'a', a: 'v', b: 'out', ohms: upper },
            { kind: 'resistor', id: 'b', a: 'out', b: '0', ohms: lower },
          ],
        };
        const result = solve(circuit);
        expect(result.status).toBe('solved');
        // Numerical proof tolerance, not physical resistor tolerance.
        expect(result.volts!.out).toBeCloseTo((5 * lower) / (upper + lower), 5);
        expect(result.amps!.a).toBeCloseTo(5 / (upper + lower), 8);
        expect(
          solve({ ...circuit, devices: [...circuit.devices].reverse() }).volts!.out,
        ).toBeCloseTo(result.volts!.out!, 8);
      }
  });

  it('solves series nonlinear junctions and checks current conservation', () => {
    const devices: Device[] = [
      { kind: 'resistor', id: 'R', a: 'v', b: 'a', ohms: 1000 },
      { kind: 'diode', id: 'D1', a: 'a', b: 'b', drop: 0.7, ohms: 10 },
      { kind: 'diode', id: 'D2', a: 'b', b: '0', drop: 0.7, ohms: 10 },
    ];
    const result = solve({ sources: [{ id: 's', node: 'v', volts: 5 }], devices });
    expect(result.status).toBe('solved');
    for (const branch of ['R', 'D1', 'D2']) expect(result.amps![branch]).toBeCloseTo(3.6 / 1020, 8);
  });

  it('rejects duplicate IDs and nonfinite inputs without producing measurements', () => {
    for (const volts of [NaN, Infinity, -Infinity, 13]) {
      const result = solve({ sources: [{ id: 's', node: 'v', volts }], devices: [] });
      expect(result.volts).toBeNull();
      expect(result.diagnostics[0]!.code).toBe('invalid-model');
    }
    expect(
      solve({
        sources: [
          { id: 's', node: 'v', volts: 5 },
          { id: 's', node: 'v', volts: 5 },
        ],
        devices: [],
      }).status,
    ).toBe('invalid');
  });

  it('does not reuse a previous valid solution after a floating edit', () => {
    const before = solve({ sources: [{ id: 's', node: 'in', volts: 5 }], devices: [] });
    expect(before.volts!.in).toBe(5);
    const after = solve({ sources: [], devices: [], probes: ['in'] });
    expect(after.volts).toBeNull();
    expect(after.amps).toBeNull();
    expect(after.diagnostics[0]!.hint).toContain('floating');
  });
});

describe('UART proof limitations are explicit', () => {
  it('samples correctly with bounded instruction-boundary jitter at the highest tested rate', () => {
    for (let byte = 0; byte < 256; byte++) {
      const frame = encode8n1(byte, 100, 115200);
      frame.edges = frame.edges.map((e, i) => ({ ...e, cycle: e.cycle + (i > 1 ? i % 3 : 0) }));
      expect(decode8n1(frame, 115200).byte).toBe(byte);
    }
  });

  it('reports excessive rate differences even if a particular data pattern still decodes', () => {
    const received = decode8n1(encode8n1(255, 100, 9600), 10000);
    expect(received.diagnostics.some((d) => d.code === 'uart-rate-difference')).toBe(true);
  });

  it('does not overwrite an unread USART byte', () => {
    const result = runUnoProof({ unread: true });
    expect(result.received).toBeNull();
    expect(result.unreadPreserved).toBe(0x33);
    expect(result.diagnostics.some((d) => d.code === 'uart-receive-busy')).toBe(true);
  });

  it('blocks disabled RX and TX instead of trusting the package callback', () => {
    const result = runUnoProof({ rxEnabled: false, txEnabled: false });
    expect(result.received).toBeNull();
    expect(result.transmitted).toEqual([]);
    expect(result.diagnostics.map((d) => d.code)).toContain('uart-disabled');
    expect(result.diagnostics.map((d) => d.code)).toContain('uart-receive-busy');
  });

  it('rejects unsupported USART framing instead of silently treating it as 8N1', () => {
    const result = runUnoProof({ unsupportedFrame: true });
    expect(result.received).toBeNull();
    expect(result.transmitted).toEqual([]);
    expect(result.diagnostics.map((d) => d.code)).toContain('uart-unsupported');
  });
});

import { LIMITS, solve, type Circuit, type Diagnostic, type Device } from './solver';
import { CLOCK, decode8n1, encode8n1, type Edge } from './uart';
import { runUnoProof } from './uno-proof';

export type Check = { label: string; passed: boolean; observed: string; expected: string };
export type ProofCase = {
  id: string;
  title: string;
  description: string;
  checks: Check[];
  diagnostics: Diagnostic[];
  circuit?: Circuit;
  edges?: Edge[];
  samples?: { cycle: number; level: boolean | null; bit: string }[];
  volts?: Record<string, number> | null;
  amps?: Record<string, number> | null;
};
const R = (id: string, a: string, b: string, ohms: number): Device => ({
  kind: 'resistor',
  id,
  a,
  b,
  ohms,
});
const source = { id: 'supply', node: '5V', volts: 5 };
const near = (
  label: string,
  actual: number | undefined,
  expected: number,
  tolerance = 1e-6,
): Check => ({
  label,
  passed: actual !== undefined && Math.abs(actual - expected) <= tolerance,
  observed: String(actual ?? 'unknown'),
  expected: `${expected} ± ${tolerance}`,
});
const check = (label: string, passed: boolean, observed: string, expected: string): Check => ({
  label,
  passed,
  observed,
  expected,
});

function circuitCase(
  id: string,
  title: string,
  description: string,
  circuit: Circuit,
  references: { node?: string; branch?: string; value: number }[],
  codes: string[] = [],
  invalid = false,
): ProofCase {
  const result = solve(circuit);
  const checks = [
    check(
      'Solution validity',
      result.status === (invalid ? 'invalid' : 'solved'),
      result.status,
      invalid ? 'invalid, no measurements' : 'solved',
    ),
  ];
  for (const ref of references)
    checks.push(
      near(
        ref.node ? `${ref.node} voltage (V)` : `${ref.branch} current (A)`,
        ref.node ? result.volts?.[ref.node] : result.amps?.[ref.branch!],
        ref.value,
      ),
    );
  checks.push(
    check(
      'Detected conditions',
      codes.every((code) => result.diagnostics.some((d) => d.code === code)) &&
        result.diagnostics.every((d) => codes.includes(d.code)),
      result.diagnostics.map((d) => d.code).join(', ') || 'none',
      codes.join(', ') || 'none',
    ),
  );
  if (invalid)
    checks.push(
      check(
        'No fabricated readings',
        result.volts === null && result.amps === null,
        JSON.stringify({ volts: result.volts, amps: result.amps }),
        'both null',
      ),
    );
  return {
    id,
    title,
    description,
    circuit,
    checks,
    diagnostics: result.diagnostics,
    volts: result.volts,
    amps: result.amps,
  };
}

export function electricalCases(): ProofCase[] {
  const led: Device = {
    kind: 'diode',
    id: 'LED',
    a: 'led',
    b: '0',
    drop: 2,
    ohms: 10,
    maxCurrent: 0.02,
  };
  const npn: Device = {
    kind: 'npn',
    id: 'Q',
    base: 'base',
    collector: 'collector',
    emitter: '0',
    beta: 100,
    vbe: 0.7,
    vce: 0.2,
    baseOhms: 10,
    onOhms: 10,
  };
  const transistor = (drive: number, baseR: number): Circuit => ({
    sources: [source, { id: 'input', node: 'drive', volts: drive }],
    devices: [R('RB', 'drive', 'base', baseR), R('RC', '5V', 'collector', 1000), npn],
  });
  const out = [
    circuitCase(
      'divider',
      'Voltage divider',
      'Two equal 1 kΩ resistors; independent reference: 5 × 1/2 = 2.5 V.',
      { sources: [source], devices: [R('R1', '5V', 'mid', 1000), R('R2', 'mid', '0', 1000)] },
      [
        { node: 'mid', value: 2.5 },
        { branch: 'R1', value: 0.0025 },
      ],
    ),
    circuitCase(
      'led',
      'LED with series resistor',
      'Synthetic LED: 2 V threshold, 10 Ω conducting resistance. Reference: (5 − 2)/(1000 + 10) A.',
      { sources: [source], devices: [R('R', '5V', 'led', 1000), led] },
      [
        { branch: 'LED', value: 3 / 1010 },
        { node: 'led', value: 2 + 30 / 1010 },
      ],
    ),
    circuitCase(
      'reversed-led',
      'Reversed LED',
      'The synthetic diode is reverse-biased. Zero current is accompanied by a polarity/drive hint.',
      { sources: [source], devices: [R('R', '5V', 'led', 1000), { ...led, a: '0', b: 'led' }] },
      [{ branch: 'LED', value: 0 }],
      ['not-conducting'],
    ),
    circuitCase(
      'overcurrent',
      'LED exceeds test limit',
      'The 20 mA limit belongs to this test fixture, not a verified manufacturer LED. Readings remain available with a blocking diagnostic.',
      { sources: [source], devices: [R('R', '5V', 'led', 10), led] },
      [{ branch: 'LED', value: 0.15 }],
      ['overcurrent'],
    ),
    circuitCase(
      'floating',
      'Floating input',
      'An isolated input has no unique voltage. The report must not turn it into 0 V.',
      { sources: [source], devices: [], probes: ['input'] },
      [],
      ['underdetermined'],
      true,
    ),
    circuitCase(
      'island',
      'Unpowered resistor island',
      'A resistor alone defines a voltage difference, not an absolute voltage.',
      { sources: [], devices: [R('R', 'a', 'b', 1000)] },
      [],
      ['underdetermined'],
      true,
    ),
    circuitCase(
      'short',
      'Supply short to ground',
      'Two incompatible ideal source values on ground are rejected before solving.',
      { sources: [{ ...source, node: '0' }], devices: [] },
      [],
      ['source-conflict'],
      true,
    ),
    circuitCase(
      'opposed',
      'Conflicting output drivers',
      'Ideal high and low drivers on the same net cannot be reconciled silently.',
      { sources: [source, { id: 'low-driver', node: '5V', volts: 0 }], devices: [] },
      [],
      ['source-conflict'],
      true,
    ),
    circuitCase(
      'pullup',
      'Released button with pull-up',
      'The button is open; a 10 kΩ resistor gives the input a defined source reference.',
      { sources: [source], devices: [R('pullup', '5V', 'input', 10000)] },
      [{ node: 'input', value: 5 }],
    ),
    circuitCase(
      'button',
      'Pressed button',
      'The proof uses a 1 Ω closed switch plus a 10 kΩ pull-up.',
      {
        sources: [source],
        devices: [R('pullup', '5V', 'input', 10000), R('button', 'input', '0', 1)],
      },
      [{ node: 'input', value: 5 / 10001 }],
    ),
    circuitCase(
      'npn-off',
      'NPN switch off',
      'Synthetic forward-only switching model with a grounded emitter; base drive is 0 V.',
      transistor(0, 1000),
      [
        { node: 'collector', value: 5 },
        { branch: 'Q', value: 0 },
      ],
    ),
    circuitCase(
      'npn-on',
      'NPN switch on',
      'Synthetic saturation reference: (5 − 0.2)/(1000 + 10) A. This is not a calibrated 2N3904 model.',
      transistor(5, 1000),
      [
        { branch: 'Q', value: 4.8 / 1010 },
        { branch: 'Q:base', value: 4.3 / 1010 },
      ],
    ),
    circuitCase(
      'npn-base-limited',
      'Insufficient transistor base drive',
      'Reference for the model’s current-limited region: IC = 100 × (5 − 0.7)/(1,000,000 + 10). Amplifier fidelity is not claimed.',
      transistor(5, 1e6),
      [{ branch: 'Q', value: (100 * 4.3) / 1000010 }],
      ['base-limited'],
    ),
    circuitCase(
      'invalid-value',
      'Invalid component value',
      'NaN must be rejected before it can become a measurement.',
      { sources: [source], devices: [R('R', '5V', '0', NaN)] },
      [],
      ['invalid-model'],
      true,
    ),
  ];
  // An independent series-divider reference at the maximum supported node count.
  const devices = Array.from({ length: 31 }, (_, i) =>
    R(`R${i}`, i === 0 ? '5V' : `n${i}`, i === 30 ? '0' : `n${i + 1}`, 1000),
  );
  out.push(
    circuitCase(
      'capacity-boundary',
      '32-node series network',
      '31 equal series resistors; voltage follows the remaining resistor count.',
      { sources: [source], devices },
      [
        { node: 'n15', value: (5 * 16) / 31 },
        { branch: 'R0', value: 5 / 31000 },
      ],
    ),
  );
  out.push(
    circuitCase(
      'capacity',
      'Circuit too large',
      'The explicit proof limit prevents unbounded numerical work.',
      {
        sources: [source],
        devices: [],
        probes: Array.from({ length: LIMITS.nodes }, (_, i) => `x${i}`),
      },
      [],
      ['capacity'],
      true,
    ),
  );
  const constrained = solve({
    sources: [source],
    devices: [R('R', '5V', '0', 1000)],
    probes: ['sense'],
  });
  if (constrained.status !== 'invalid') throw new Error('Internal reference case must be invalid');
  const noConvergence = solve(
    { sources: [source], devices: [R('R', '5V', 'led', 1000), { ...led, a: '0', b: 'led' }] },
    1,
  );
  out.push({
    id: 'non-convergence',
    title: 'Numerical budget exhausted',
    description:
      'An intentionally tiny iteration budget demonstrates an explicit failure, with no stale values.',
    diagnostics: noConvergence.diagnostics,
    volts: noConvergence.volts,
    amps: noConvergence.amps,
    checks: [
      check(
        'Visible numerical failure',
        noConvergence.status === 'invalid' &&
          noConvergence.volts === null &&
          noConvergence.diagnostics.some((d) => d.code === 'non-convergence'),
        noConvergence.status,
        'invalid + non-convergence',
      ),
    ],
  });
  return out;
}

export function uartCases(): ProofCase[] {
  const out: ProofCase[] = [];
  for (const baud of [9600, 19200, 38400, 57600, 115200]) {
    let errors = 0;
    for (let byte = 0; byte < 256; byte++) {
      const decoded = decode8n1(encode8n1(byte, 100, baud), baud);
      if (decoded.byte !== byte || decoded.diagnostics.length) errors++;
    }
    out.push({
      id: `uart-${baud}`,
      title: `UART: all bytes at ${baud} baud`,
      description:
        'All 256 byte values are reconstructed from bit-center samples of generated 8N1 line frames.',
      diagnostics: [],
      checks: [
        check(
          'Exhaustive byte round trip',
          errors === 0,
          `${errors} failures`,
          '0 failures / 256 bytes',
        ),
      ],
    });
  }
  for (const fault of ['none', 'wire', 'ground', 'baud', 'stop', 'floating'] as const) {
    const frame = encode8n1(0x55, 100, 9600);
    if (fault === 'wire') frame.edges = [];
    if (fault === 'stop') frame.edges[frame.edges.length - 1]!.level = false;
    if (fault === 'floating') frame.edges[4]!.level = null;
    const reception = decode8n1(frame, fault === 'baud' ? 19200 : 9600, fault !== 'ground');
    const code = {
      none: '',
      wire: 'uart-no-start',
      ground: 'uart-ground',
      baud: 'uart-rate-difference',
      stop: 'uart-framing',
      floating: 'uart-floating',
    }[fault];
    out.push({
      id: `uart-${fault}`,
      title: `UART wiring: ${fault === 'none' ? 'working' : fault}`,
      description:
        'Line samples determine the received byte. A missing connection or reference cannot be bypassed by forwarding a byte.',
      diagnostics: reception.diagnostics,
      edges: frame.edges,
      samples: reception.samples,
      checks: [
        check(
          'Expected receive outcome',
          fault === 'none'
            ? reception.byte === 0x55 && !reception.diagnostics.length
            : reception.diagnostics.some((d) => d.code === code) && reception.byte === null,
          reception.byte === null ? 'no byte' : `0x${reception.byte.toString(16)}`,
          fault === 'none' ? '0x55' : `no byte; ${code}`,
        ),
      ],
    });
  }
  return out;
}

export function integrationCases(): ProofCase[] {
  const regular = runUnoProof();
  const stepped = runUnoProof({ chunk: 1 });
  const detached = runUnoProof({ connected: false });
  return [
    {
      id: 'uno',
      title: 'Real Uno execution + pulse-driven LED + UART',
      description:
        'A short AVR instruction program transmits U while toggling PB5. Each pulse resolves the LED circuit. UART frames traverse an explicitly solved test lead; K is sampled into the real receive register.',
      diagnostics: regular.diagnostics,
      edges: regular.transmitted[0]?.frame.edges,
      samples: regular.transmitted[0]?.reception.samples,
      checks: [
        check(
          'Transmit through sampled line',
          regular.transmitted.length >= 2 &&
            regular.transmitted.every((t) => t.reception.byte === 0x55),
          `${regular.transmitted.length} frames`,
          'at least 2 frames containing U',
        ),
        near('Receive register', regular.received ?? undefined, 0x4b, 0),
        check(
          'Circuit solves on pulse transitions',
          regular.pwmTransitions > 100 && regular.electricalSolves >= regular.pwmTransitions,
          `${regular.pwmTransitions} pulses / ${regular.electricalSolves} solves`,
          '>100 pulse transitions, each solved',
        ),
        check(
          'Instruction-level event service',
          regular.maxServiceDelay <= 3,
          `${regular.maxServiceDelay} cycles`,
          '≤3 cycles for this instruction program',
        ),
        check(
          'No unexpected diagnostics',
          regular.diagnostics.length === 0,
          `${regular.diagnostics.length}`,
          '0',
        ),
      ],
    },
    {
      id: 'step-equivalence',
      title: 'Stepping preserves circuit results',
      description:
        'The same real instruction stream is executed with one-cycle and 1000-cycle host chunks. Circuit callbacks still run between instructions.',
      diagnostics: [],
      checks: [
        check(
          'Identical electrical and serial outcome',
          JSON.stringify({
            tx: regular.transmitted,
            rx: regular.received,
            pulses: regular.pwmTransitions,
            cycles: regular.cycles,
          }) ===
            JSON.stringify({
              tx: stepped.transmitted,
              rx: stepped.received,
              pulses: stepped.pwmTransitions,
              cycles: stepped.cycles,
            }),
          `${stepped.pwmTransitions} pulses`,
          `${regular.pwmTransitions} pulses and identical serial samples`,
        ),
      ],
    },
    {
      id: 'uno-unplugged',
      title: 'Real Uno with UART wire removed',
      description:
        'The firmware continues transmitting; neither the terminal nor the MCU receive register gets a byte through the missing lead.',
      diagnostics: detached.diagnostics,
      checks: [
        check(
          'No serial bypass',
          detached.transmitted.length > 0 &&
            detached.transmitted.every((t) => t.reception.byte === null) &&
            detached.received === null &&
            detached.diagnostics.some((d) => d.code === 'uart-no-start'),
          `RX=${detached.received}`,
          'no delivered byte + diagnostic',
        ),
      ],
    },
    {
      id: 'benchmark',
      title: 'Measured proof workload',
      description:
        'Host timing is informational and machine-dependent; this is not a promise of real-time firmware performance. Simulated span is 2.25 ms.',
      diagnostics: [],
      checks: [
        check(
          'Bounded combined run',
          regular.elapsedMs < 5000,
          `${regular.elapsedMs.toFixed(1)} ms host time; ${((regular.cycles / CLOCK) * 1000).toFixed(3)} ms simulated`,
          '<5000 ms smoke-test budget',
        ),
      ],
    },
  ];
}

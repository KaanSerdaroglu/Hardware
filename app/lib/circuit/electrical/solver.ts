/** Bounded quasi-static PWL kernel. Production profiles live in network.ts. */
export type Diagnostic = {
  code: string;
  severity: 'warning' | 'error';
  affected: string[];
  observation: string;
  hint: string;
};

type Branch = { id: string; a: string; b: string; maxCurrent?: number };
export type Device =
  | (Branch & { kind: 'resistor'; ohms: number })
  | (Branch & { kind: 'diode'; drop: number; ohms: number })
  | {
      kind: 'npn';
      id: string;
      base: string;
      collector: string;
      emitter: string;
      beta: number;
      vbe: number;
      vce: number;
      baseOhms: number;
      onOhms: number;
      maxCurrent?: number;
    };
export type Circuit = {
  sources: { id: string; node: string; volts: number }[];
  devices: Device[];
  probes?: string[];
};
export type Solution = {
  status: 'solved' | 'invalid';
  volts: Record<string, number> | null;
  amps: Record<string, number> | null;
  diagnostics: Diagnostic[];
  iterations: number;
  residual: number | null;
};

export const LIMITS = {
  nodes: 32,
  devices: 64,
  iterations: 80,
  residual: 1e-9,
  voltageStep: 1e-7,
} as const;
export const issue = (
  code: string,
  affected: string[],
  observation: string,
  hint: string,
  severity: Diagnostic['severity'] = 'error',
): Diagnostic => ({ code, affected, observation, hint, severity });

export function deviceNodes(d: Device): string[] {
  return d.kind === 'npn' ? [d.base, d.collector, d.emitter] : [d.a, d.b];
}
/** Independent KCL branches; emitter current is the sum, not a third independent branch. */
export function deviceBranches(d: Device): { id: string; a: string; b: string }[] {
  return d.kind === 'npn'
    ? [
        { id: d.id, a: d.collector, b: d.emitter },
        { id: `${d.id}:base`, a: d.base, b: d.emitter },
      ]
    : [{ id: d.id, a: d.a, b: d.b }];
}

/** Gaussian elimination with scaled partial pivoting. Never regularize a floating node to zero. */
function linearSolve(matrix: number[][], rhs: number[]): number[] | null {
  const a = matrix.map((row, i) => [...row, rhs[i]!]);
  const n = a.length;
  const scales = matrix.map((row) => Math.max(...row.map(Math.abs)));
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++)
      if (
        Math.abs(a[row]![col]!) / (scales[row] || 1) >
        Math.abs(a[pivot]![col]!) / (scales[pivot] || 1)
      )
        pivot = row;
    if (!scales[pivot] || Math.abs(a[pivot]![col]!) / scales[pivot]! < 1e-12) return null;
    [a[col], a[pivot]] = [a[pivot]!, a[col]!];
    [scales[col], scales[pivot]] = [scales[pivot]!, scales[col]!];
    for (let row = col + 1; row < n; row++) {
      const factor = a[row]![col]! / a[col]![col]!;
      for (let j = col; j <= n; j++) a[row]![j] = a[row]![j]! - factor * a[col]![j]!;
    }
  }
  const x = Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let b = a[row]![n]!;
    for (let j = row + 1; j < n; j++) b -= a[row]![j]! * x[j]!;
    x[row] = b / a[row]![row]!;
  }
  return x.every(Number.isFinite) ? x : null;
}

export function solve(circuit: Circuit, maxIterations: number = LIMITS.iterations): Solution {
  const diagnostics: Diagnostic[] = [];
  const invalid = (iterations = 0): Solution => ({
    status: 'invalid',
    volts: null,
    amps: null,
    diagnostics,
    iterations,
    residual: null,
  });
  const names = [
    ...new Set([
      '0',
      ...circuit.sources.map((s) => s.node),
      ...circuit.devices.flatMap(deviceNodes),
      ...(circuit.probes ?? []),
    ]),
  ];
  if (
    names.length > LIMITS.nodes ||
    circuit.devices.flatMap(deviceBranches).length > LIMITS.devices ||
    circuit.sources.length > LIMITS.nodes
  ) {
    diagnostics.push(
      issue(
        'capacity',
        [],
        `The model supports ${LIMITS.nodes} nodes and ${LIMITS.devices} current branches.`,
        'Reduce the circuit size; larger circuits have not been validated.',
      ),
    );
    return invalid();
  }
  const ids = [...circuit.sources, ...circuit.devices].map((d) => d.id);
  if (
    new Set(ids).size !== ids.length ||
    ids.some((id) => !id) ||
    names.some((n) => !n) ||
    !Number.isInteger(maxIterations) ||
    maxIterations < 1 ||
    maxIterations > LIMITS.iterations
  ) {
    diagnostics.push(
      issue(
        'invalid-model',
        [],
        'Identifiers must be unique and iteration limits must be within the model budget.',
        'Use distinct identifiers and a valid bounded iteration limit.',
      ),
    );
    return invalid();
  }
  const fixed = new Map<string, number>([['0', 0]]);
  for (const s of circuit.sources) {
    if (!Number.isFinite(s.volts) || Math.abs(s.volts) > 12)
      diagnostics.push(
        issue(
          'invalid-model',
          [s.id],
          'A source is outside the finite ±12 V model range.',
          'Use a source in the validated range.',
        ),
      );
    if (fixed.has(s.node) && fixed.get(s.node) !== s.volts)
      diagnostics.push(
        issue(
          'source-conflict',
          [s.id, s.node],
          `Incompatible ideal sources share node ${s.node}.`,
          'Separate the conflicting supplies or remove the short to ground.',
        ),
      );
    fixed.set(s.node, s.volts);
  }
  for (const d of circuit.devices) {
    const positive = d.kind === 'npn' ? [d.beta, d.baseOhms, d.onOhms] : [d.ohms];
    const drops = d.kind === 'npn' ? [d.vbe, d.vce] : d.kind === 'diode' ? [d.drop] : [];
    if (
      positive.some((v) => !Number.isFinite(v) || v < 1e-6 || v > 1e7) ||
      drops.some((v) => !Number.isFinite(v) || v <= 0 || v > 5) ||
      (d.maxCurrent !== undefined && (!Number.isFinite(d.maxCurrent) || d.maxCurrent <= 0))
    )
      diagnostics.push(
        issue(
          'invalid-model',
          [d.id],
          'A device parameter is outside the supported model range.',
          'Use finite positive resistance/gain/limits and a supported forward drop.',
        ),
      );
  }
  if (diagnostics.length) return invalid();
  const unknown = names.filter((n) => !fixed.has(n));
  const index = new Map(unknown.map((n, i) => [n, i]));
  type Current = {
    id: string;
    a: string;
    b: string;
    value: number;
    derivatives: [string, number][];
  };
  function evaluate(x: number[], seed = false) {
    const voltage = (n: string) => fixed.get(n) ?? x[index.get(n)!]!;
    const currents: Current[] = [];
    const branch = (
      id: string,
      a: string,
      b: string,
      value: number,
      derivatives: [string, number][],
    ) => currents.push({ id, a, b, value, derivatives });
    for (const d of circuit.devices) {
      if (d.kind !== 'npn') {
        const delta = voltage(d.a) - voltage(d.b) - (d.kind === 'diode' ? d.drop : 0);
        const g = !seed && d.kind === 'diode' && delta <= 0 ? 0 : 1 / d.ohms;
        branch(d.id, d.a, d.b, delta * g || 0, [
          [d.a, g],
          [d.b, -g],
        ]);
      } else {
        const be = voltage(d.base) - voltage(d.emitter) - d.vbe;
        const ce = voltage(d.collector) - voltage(d.emitter) - d.vce;
        const gb = seed || be > 0 ? 1 / d.baseOhms : 0;
        const ib = (seed ? be : Math.max(0, be)) / d.baseOhms;
        branch(`${d.id}:base`, d.base, d.emitter, ib, [
          [d.base, gb],
          [d.emitter, -gb],
        ]);
        const available = Math.max(0, ce) / d.onOhms;
        const ic = seed ? ce / d.onOhms : Math.min(d.beta * ib, available);
        const deriv: [string, number][] =
          !seed && d.beta * ib <= available
            ? [
                [d.base, d.beta * gb],
                [d.emitter, -d.beta * gb],
              ]
            : [
                [d.collector, seed || ce > 0 ? 1 / d.onOhms : 0],
                [d.emitter, seed || ce > 0 ? -1 / d.onOhms : 0],
              ];
        branch(d.id, d.collector, d.emitter, ic, deriv);
      }
    }
    const residual = Array<number>(unknown.length).fill(0);
    const jacobian = unknown.map(() => Array<number>(unknown.length).fill(0));
    for (const c of currents)
      for (const [node, sign] of [
        [c.a, 1],
        [c.b, -1],
      ] as const) {
        const row = index.get(node);
        if (row === undefined) continue;
        residual[row] = residual[row]! + sign * c.value;
        for (const [n, g] of c.derivatives) {
          const col = index.get(n);
          if (col !== undefined) jacobian[row]![col] = jacobian[row]![col]! + sign * g;
        }
      }
    return { residual, jacobian, currents, norm: Math.max(0, ...residual.map(Math.abs)), voltage };
  }
  // Seed junction voltages with their conducting linear regions. Starting every junction off
  // falsely makes a valid series diode chain singular. This guess is NEVER a reported solution:
  // all final residual/rank checks use the actual piecewise models, without artificial leakage.
  const seed = evaluate(
    unknown.map(() => 0),
    true,
  );
  let x =
    linearSolve(
      seed.jacobian,
      seed.residual.map((v) => -v),
    ) ?? unknown.map(() => 0);
  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    const state = evaluate(x);
    // Check rank even with zero residual: an unpowered island has no unique voltage.
    const delta = linearSolve(
      state.jacobian,
      state.residual.map((v) => -v),
    );
    if (!delta) {
      diagnostics.push(
        issue(
          'underdetermined',
          unknown,
          'This network has no unique voltage solution in the current model.',
          'Check for floating terminals, an absent return path, or an unsupported operating point.',
        ),
      );
      return invalid(iteration);
    }
    if (
      state.norm <= LIMITS.residual &&
      Math.max(0, ...delta.map(Math.abs)) <= LIMITS.voltageStep
    ) {
      const amps = Object.fromEntries(state.currents.map((c) => [c.id, c.value]));
      for (const d of circuit.devices) {
        if (d.maxCurrent !== undefined && Math.abs(amps[d.id]!) > d.maxCurrent)
          diagnostics.push(
            issue(
              'overcurrent',
              [d.id],
              `${Math.abs(amps[d.id]!).toPrecision(5)} A exceeds the configured ${d.maxCurrent} A test limit.`,
              'Increase series resistance or reduce the applied voltage before running.',
            ),
          );
        if (d.kind === 'diode' && amps[d.id] === 0)
          diagnostics.push(
            issue(
              'not-conducting',
              [d.id],
              'This diode model is not conducting under the present bias.',
              'If conduction was intended, check polarity, drive voltage and the return path.',
              'warning',
            ),
          );
        if (d.kind === 'npn' && state.voltage(d.collector) < state.voltage(d.emitter))
          diagnostics.push(
            issue(
              'model-limit',
              [d.id],
              'Reverse collector/emitter operation is outside this switching model.',
              'Check transistor terminal assignments; this proof does not model reverse operation.',
            ),
          );
        if (
          d.kind === 'npn' &&
          amps[`${d.id}:base`]! > 0 &&
          state.voltage(d.collector) - state.voltage(d.emitter) >
            d.vce + amps[d.id]! * d.onOhms + 1e-6
        )
          diagnostics.push(
            issue(
              'base-limited',
              [d.id],
              'Base drive limits collector current in this test model; the switch is not saturated.',
              'If a fully on switch was intended, check base resistance, drive voltage and load current.',
              'warning',
            ),
          );
      }
      return {
        status: 'solved',
        volts: Object.fromEntries(names.map((n) => [n, state.voltage(n)])),
        amps,
        diagnostics,
        iterations: iteration,
        residual: state.norm,
      };
    }
    let accepted = false;
    for (let factor = 1; factor >= 1 / 1048576; factor /= 2) {
      const candidate = x.map((v, i) => v + factor * delta[i]!);
      if (evaluate(candidate).norm < state.norm) {
        x = candidate;
        accepted = true;
        break;
      }
    }
    if (!accepted) break;
  }
  diagnostics.push(
    issue(
      'non-convergence',
      unknown,
      'The bounded solver did not converge; no measurements are valid.',
      'Check the circuit or simplify it. This may be a model limitation rather than a wiring mistake.',
    ),
  );
  return invalid(maxIterations);
}

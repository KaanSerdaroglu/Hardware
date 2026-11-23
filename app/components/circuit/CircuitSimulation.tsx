import { useMemo, useState, type ReactNode } from 'react';
import profiles from '../../../content/circuit/electrical.json';
import type { CircuitProject, TerminalRef } from '../../schemas/circuit';
import type { CircuitSession } from '../../lib/circuit/session';
import type { CircuitClient } from '../../lib/circuit/electrical/client';
import type { Event, Snapshot } from '../../lib/circuit/electrical/types';
import { electricalExample, EXAMPLES, type Example } from '../../lib/circuit/electrical/examples';
import { endpointLabel, terminalKey } from '../../lib/circuit/catalog';
import { compileNets } from '../../lib/circuit/project';
import { CircuitTerminal } from './CircuitTerminal';
import { ProfileReferences } from './ProfileReferences';

const References = ProfileReferences;
export function CircuitSimulation({
  client,
  session,
  project,
  snapshot,
  loading,
  error,
  inspect,
  onInspect,
  onSelect,
  children,
}: {
  children?: ReactNode;
  client: CircuitClient;
  session: CircuitSession;
  project: CircuitProject;
  snapshot: Snapshot | null;
  loading: boolean;
  error: string | null;
  inspect: TerminalRef;
  onInspect: (ref: TerminalRef) => void;
  onSelect: (id: string) => void;
}) {
  const [speed, setSpeed] = useState(1),
    [example, setExample] = useState<Example>('Powered LED');
  const [watched, setWatched] = useState('PD6');
  const allNets = useMemo(() => compileNets(project), [project]);
  const nets = allNets.filter((n) => n.externallyConnected);
  const inspectedNet = allNets.find((n) =>
    n.terminals.some((t) => terminalKey(t) === terminalKey(inspect)),
  );
  const inspectedVoltage = inspectedNet ? snapshot?.reading.volts[inspectedNet.id] : null;
  const active = snapshot?.events.filter((e) => !e.resolved) ?? [];
  const history = snapshot?.events.filter((e) => e.resolved) ?? [];
  const selectAffected = (affected: string[]) => {
    const net = allNets.find((n) => affected.includes(n.id));
    const part = project.components.find((c) => affected.includes(c.id));
    if (net) {
      onInspect(net.terminals[0]!);
      onSelect(net.terminals[0]!.component);
    } else if (part) onSelect(part.id);
  };
  const entry = (e: Event, index: number) => (
    <li key={`${e.code}:${e.cycle}:${index}`}>
      <strong>
        {e.resolved ? 'Resolved' : e.severity === 'error' ? 'Stopped' : 'Notice'}: {e.observation}
      </strong>
      <p>{e.hint}</p>
      <p className="circuit-muted">
        At {(e.cycle / 16000).toFixed(3)} ms; revision {e.revision}. Affected:{' '}
        {e.affected.join(', ') || 'whole circuit'}.
      </p>
      <button
        onClick={() => selectAffected(e.affected)}
        disabled={
          !e.affected.some(
            (a) => allNets.some((n) => n.id === a) || project.components.some((c) => c.id === a),
          )
        }
      >
        Inspect affected objects
      </button>
      <div className="circuit-references">
        <References source={e.source} />
      </div>
    </li>
  );
  const edges = snapshot?.trace.filter((e) => e.pin === watched) ?? [];
  const start = edges[0]?.cycle ?? 0,
    end = snapshot?.cycle ?? 1,
    span = Math.max(1, end - start);
  const points = edges
    .flatMap((e, i) => {
      const x = 10 + ((e.cycle - start) / span) * 580;
      const x2 = 10 + (((edges[i + 1]?.cycle ?? end) - start) / span) * 580;
      const y = e.level === null ? 45 : e.level ? 20 : 70;
      return [`${x},${y}`, `${x2},${y}`];
    })
    .join(' ');
  return (
    <section className="circuit-section circuit-simulation" aria-labelledby="simulation-title">
      <h2 id="simulation-title" className="visually-hidden">
        Electrical simulation
      </h2>
      <div className="circuit-row circuit-example-bar">
        <label>
          Example circuit
          <select value={example} onChange={(e) => setExample(e.target.value as Example)}>
            {EXAMPLES.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <button
          onClick={() => session.edit((p) => Object.assign(p, electricalExample(example)), true)}
        >
          Load example <span className="visually-hidden">(replaces draft; undo available)</span>
        </button>
        <span className="circuit-muted circuit-example-note">
          Replaces draft; Undo restores it.
        </span>
      </div>
      <div className="circuit-row circuit-run-bar">
        <button
          disabled={
            loading || !!error || !!snapshot?.running || active.some((e) => e.severity === 'error')
          }
          onClick={() => client.run(speed)}
        >
          Run circuit
        </button>
        <button disabled={!snapshot?.running} onClick={() => client.stop()}>
          Pause circuit
        </button>
        <button
          disabled={loading || !!error || project.program.kind === 'none'}
          onClick={() => client.step(1)}
        >
          Step instruction
        </button>
        <button
          disabled={loading || !!error || project.program.kind === 'none'}
          onClick={() => client.step(16000)}
        >
          Step up to 1 ms
        </button>
        <button disabled={loading} onClick={() => client.reset()}>
          Reset simulation
        </button>
        <label>
          Target speed
          <select
            value={speed}
            onChange={(e) => {
              const value = Number(e.target.value);
              setSpeed(value);
              if (snapshot?.running) client.run(value);
            }}
          >
            <option value={0.01}>0.01×</option>
            <option value={0.1}>0.1×</option>
            <option value={1}>1×</option>
            <option value={4}>4×</option>
          </select>
        </label>
      </div>
      <p data-testid="circuit-run-state">
        {loading ? 'Loading and checking circuit…' : snapshot?.running ? 'Running' : 'Paused'} ·
        Simulated time: {((snapshot?.cycle ?? 0) / 16000).toFixed(3)} ms · {snapshot?.cycle ?? 0}{' '}
        cycles.
      </p>
      {children}
      <details className="circuit-run-help">
        <summary>Simulation controls and limits</summary>
        <p>
          Quasi-static teaching models. The Uno is already powered. Grounded-emitter NPN switching
          and a wired virtual UART terminal are supported.
        </p>
        <p className="circuit-muted">
          Speed is a target; large circuits may run slower. Instruction steps finish one
          instruction; time steps are bounded and may advance less than 1 ms. Electrical edits
          pause; movement preserves execution. Reset restarts the program and releases buttons.
          Restored projects start paused.
        </p>
      </details>
      {project.program.kind === 'none' && (
        <p>
          No MCU program selected. DC measurements and live controls work; open Saved program in
          Tools to execute instructions.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="circuit-row">
        {project.components.map((c) =>
          c.kind === 'pushbutton' ? (
            <button
              key={c.id}
              disabled={loading || !!error}
              aria-pressed={snapshot?.pressed.includes(c.id) ?? false}
              onClick={() => client.button(c.id, !snapshot?.pressed.includes(c.id))}
            >
              {snapshot?.pressed.includes(c.id) ? 'Release' : 'Press'} {c.label}
            </button>
          ) : c.kind === 'potentiometer' ? (
            <label key={c.id}>
              {c.label} position: {Math.round(c.parameters.position * 100)}%
              <input
                aria-label={`${c.label} live position`}
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={c.parameters.position}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  session.edit((p) => {
                    const pot = p.components.find((x) => x.id === c.id);
                    if (pot?.kind === 'potentiometer') pot.parameters.position = value;
                  });
                }}
              />
            </label>
          ) : null,
        )}
      </div>
      <h3>Measurements</h3>
      {inspectedNet && (
        <p>
          Inspected terminal: {endpointLabel(project.components, inspect)} —{' '}
          {inspectedVoltage == null ? 'Unknown' : `${inspectedVoltage.toFixed(4)} V`} relative to
          GND.
        </p>
      )}
      <p>
        Voltages are relative to circuit GND. Unknown means no unique supported solution. Currents
        are instantaneous; LED glow averages current over simulated time.
      </p>
      <div className="circuit-measurements">
        <table>
          <caption>Connected nets</caption>
          <thead>
            <tr>
              <th>Connection</th>
              <th>Voltage</th>
              <th>Inspect</th>
            </tr>
          </thead>
          <tbody>
            {nets.map((n) => {
              const v = snapshot?.reading.volts[n.id];
              return (
                <tr
                  key={n.id}
                  data-selected={n.terminals.some((t) => terminalKey(t) === terminalKey(inspect))}
                >
                  <td>
                    {n.terminals
                      .filter(
                        (t) =>
                          project.components.find((c) => c.id === t.component)?.kind !==
                          'breadboard',
                      )
                      .slice(0, 3)
                      .map((t) => endpointLabel(project.components, t))
                      .join(' ↔ ') || n.id}
                  </td>
                  <td>{v == null ? 'Unknown' : `${v.toFixed(4)} V`}</td>
                  <td>
                    <button
                      onClick={() => {
                        onInspect(n.terminals[0]!);
                        onSelect(n.terminals[0]!.component);
                      }}
                    >
                      Inspect net
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <table>
          <caption>Branch currents</caption>
          <thead>
            <tr>
              <th>Branch and direction</th>
              <th>Current</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(snapshot?.reading.amps ?? {}).map(([id, a]) => (
              <tr key={id}>
                <td>
                  {project.components.find(
                    (c) =>
                      id === c.id ||
                      id.startsWith(c.id + ':') ||
                      (id.startsWith('uart:') && id.split(':')[1] === c.id),
                  )?.label ?? (id === 'usb-serial:d0' ? 'Uno USB-serial link (RN4)' : id)}{' '}
                  · {snapshot?.reading.directions[id]}
                </td>
                <td>{a == null ? 'Unknown' : `${(a * 1000).toFixed(4)} mA`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {project.components.some((c) => c.kind === 'npn') && (
        <div className="circuit-measurements">
          <table>
            <caption>NPN operating points · instantaneous switching estimates</caption>
            <thead>
              <tr>
                <th>Transistor / state</th>
                <th>VBE / VCE</th>
                <th>Power</th>
              </tr>
            </thead>
            <tbody>
              {project.components
                .filter((c) => c.kind === 'npn')
                .map((c) => {
                  const reading = snapshot?.reading.transistors[c.id];
                  return (
                    <tr key={c.id} data-testid={`npn-state-${c.id}`}>
                      <td>
                        <button onClick={() => onSelect(c.id)}>{c.label}</button> ·{' '}
                        {reading?.state ?? 'Unknown'}
                      </td>
                      <td>
                        {reading?.vbe == null ? 'Unknown' : `${reading.vbe.toFixed(4)} V`} /{' '}
                        {reading?.vce == null ? 'Unknown' : `${reading.vce.toFixed(4)} V`}
                      </td>
                      <td>
                        {reading?.watts == null
                          ? 'Unknown'
                          : `${(reading.watts * 1000).toFixed(3)} mW`}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          <p>
            Collector and base currents enter the transistor; emitter current is their sum leaving
            it. Limited base drive is a switching estimate, not amplifier validation.{' '}
            <References source="npn" />
          </p>
        </div>
      )}
      {project.components.map((c) =>
        c.kind === 'uart' ? (
          <CircuitTerminal
            key={c.id}
            client={client}
            project={project}
            component={c}
            snapshot={snapshot}
            nets={allNets}
            disabled={loading || !!error}
          />
        ) : null,
      )}
      {snapshot?.adc && (
        <p data-testid="adc-sample">
          Last ADC sample: A{snapshot.adc.channel} = {snapshot.adc.volts.toFixed(4)} V →{' '}
          {snapshot.adc.value} / 1023 at {(snapshot.adc.cycle / 16000).toFixed(3)} ms.
        </p>
      )}
      <details>
        <summary>Digital logic analyser</summary>
        <label>
          Trace pin
          <select value={watched} onChange={(e) => setWatched(e.target.value)}>
            {Object.keys(snapshot?.reading.pins ?? {}).map((pin) => (
              <option key={pin}>{pin}</option>
            ))}
          </select>
        </label>
        <svg
          role="img"
          aria-label={`${watched} digital trace; high at top, unknown in the middle, low at bottom`}
          viewBox="0 0 600 90"
          className="circuit-trace"
        >
          <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
        <p>
          {(start / 16000).toFixed(3)}–{(end / 16000).toFixed(3)} ms. High at top, unknown in the
          middle, low at bottom. Keeps the latest 512 transitions across all pins;{' '}
          {snapshot?.droppedEdges ?? 0} older display edges omitted. Electrical feedback is never
          truncated. PD0/PD1 show solved net levels; while USART0 transmits, the PD1 waveform is
          generated by this model from the byte and frame settings (avr8js supplies bytes, not a pin
          waveform).
        </p>
        <details>
          <summary>Trace values</summary>
          <ol>
            {edges.slice(-24).map((e, i) => (
              <li key={i}>
                {e.cycle} cycles: {e.level === null ? 'Unknown' : e.level ? 'High' : 'Low'}
              </li>
            ))}
          </ol>
        </details>
      </details>
      <h3>Simulation diagnostics ({active.length} active)</h3>
      <p className="visually-hidden" aria-live="polite" data-testid="diagnostics-announcement">
        {active.length
          ? `${active.length} active finding${active.length === 1 ? '' : 's'}${active.some((e) => e.severity === 'error') ? ', simulation stopped' : ''}: ${active
              .slice(-1)
              .map((e) => e.hint)
              .join('')}`
          : ''}
      </p>
      {!loading && !error && active.length === 0 && (
        <p>No active findings from the supported checks.</p>
      )}
      <ul className="circuit-sim-diagnostics">{active.map(entry)}</ul>
      <details>
        <summary>Resolved simulation diagnostics ({history.length})</summary>
        <p>Active findings are retained; history keeps the most recent 100 resolved occurrences.</p>
        <ul>{history.map(entry)}</ul>
      </details>
      <details>
        <summary>Electrical models, limits and sources</summary>
        {profiles.map((p) => (
          <div key={p.id}>
            <h3>
              {p.id === 'gpio'
                ? 'GPIO'
                : p.id === 'adc'
                  ? 'ADC'
                  : p.id === 'uart'
                    ? 'UART terminal and USART0'
                    : p.id.charAt(0).toUpperCase() + p.id.slice(1)}
            </h3>
            <p>{p.text}</p>
            <div className="circuit-references">
              <References source={p.id as Event['source']} />
            </div>
          </div>
        ))}
      </details>
    </section>
  );
}

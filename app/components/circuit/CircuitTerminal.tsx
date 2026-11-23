import { useEffect, useRef, useState } from 'react';
import type { CircuitComponent, CircuitProject } from '../../schemas/circuit';
import type { CircuitClient } from '../../lib/circuit/electrical/client';
import type { Snapshot } from '../../lib/circuit/electrical/types';
import { endpointLabel, terminalKey } from '../../lib/circuit/catalog';
import type { compileNets } from '../../lib/circuit/project';

const ENDINGS = { None: '', 'LF (\\n)': '\n', 'CR + LF (\\r\\n)': '\r\n' } as const;
type Ending = keyof typeof ENDINGS;

/**
 * The virtual UART terminal's monitor. Typed text is queued on the terminal's TX line and
 * reaches the Uno only through the wired circuit; the transcript shows what its RX decoded.
 */
export function CircuitTerminal({
  client,
  project,
  component,
  snapshot,
  nets,
  disabled,
}: {
  client: CircuitClient;
  project: CircuitProject;
  component: Extract<CircuitComponent, { kind: 'uart' }>;
  snapshot: Snapshot | null;
  nets: ReturnType<typeof compileNets>;
  disabled: boolean;
}) {
  const [draft, setDraft] = useState('');
  const [ending, setEnding] = useState<Ending>('LF (\\n)');
  const log = useRef<HTMLPreElement>(null);
  const view = snapshot?.uart.terminals[component.id];
  const mcu = snapshot?.uart.mcu;
  const transcript = view?.transcript ?? [];
  const length = transcript.reduce((n, e) => n + e.text.length, 0);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [length]);
  const wiredTo = (terminal: string) => {
    const net = nets.find((n) =>
      n.terminals.some(
        (t) => terminalKey(t) === terminalKey({ component: component.id, terminal }),
      ),
    );
    const others = (net?.terminals ?? []).filter(
      (t) =>
        t.component !== component.id &&
        project.components.find((c) => c.id === t.component)?.kind !== 'breadboard',
    );
    return others.length
      ? others
          .slice(0, 3)
          .map((t) => endpointLabel(project.components, t))
          .join(', ')
      : 'not connected';
  };
  const noProgram = project.program.kind === 'none';
  return (
    <section className="circuit-terminal" aria-labelledby={`terminal-${component.id}`}>
      <h3 id={`terminal-${component.id}`}>
        {component.label} · {component.parameters.baud} baud 8N1
      </h3>
      <p className="circuit-muted">
        A virtual logic-level instrument, not a USB or RS-232 port. Text travels only through its
        wired TX, RX and GND terminals.
      </p>
      <ul className="circuit-terminal-wiring">
        <li>TX → {wiredTo('TX')}</li>
        <li>RX ← {wiredTo('RX')}</li>
        <li>GND — {wiredTo('GND')}</li>
        <li>
          Uno USART0:{' '}
          {mcu?.format
            ? `${mcu.format}, transmitter ${mcu.txEnabled ? 'on' : 'off'}, receiver ${mcu.rxEnabled ? 'on' : 'off'}, ${mcu.buffered} character${mcu.buffered === 1 ? '' : 's'} waiting in its receive buffer`
            : 'not enabled by the program'}
        </li>
      </ul>
      <pre
        ref={log}
        className="circuit-terminal-log"
        tabIndex={0}
        aria-label={`${component.label} transcript`}
        data-testid={`terminal-log-${component.id}`}
      >
        {transcript.length === 0 && (
          <span className="circuit-terminal-note">Nothing received yet.</span>
        )}
        {transcript.map((e, i) => (
          <span key={i} className={`circuit-terminal-${e.dir}`}>
            {e.text}
          </span>
        ))}
      </pre>
      <p className="circuit-muted">
        Received {view?.received ?? 0} · sent {view?.sent ?? 0}
        {view?.queued ? ` · ${view.queued} queued` : ''}. Sent text is shown in gold when it goes
        out on TX; carriage returns are not shown; other control bytes appear as ⟨0x..⟩.
      </p>
      <form
        className="circuit-row"
        onSubmit={(event) => {
          event.preventDefault();
          const bytes = [...new TextEncoder().encode(draft + ENDINGS[ending])];
          if (!bytes.length) return;
          client.uartSend(component.id, bytes);
          setDraft('');
        }}
      >
        <label>
          Send text
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={disabled || noProgram}
            aria-describedby={`terminal-help-${component.id}`}
          />
        </label>
        <label>
          Line ending
          <select value={ending} onChange={(e) => setEnding(e.target.value as Ending)}>
            {Object.keys(ENDINGS).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={disabled || noProgram}>
          Send
        </button>
        <button type="button" onClick={() => client.uartClear(component.id)}>
          Clear transcript
        </button>
      </form>
      <p id={`terminal-help-${component.id}`} className="circuit-muted">
        {noProgram
          ? 'Choose a program first: sending needs simulated time.'
          : 'Text is queued (up to 256 bytes) and transmitted as simulated time advances: Run or step to send it.'}
      </p>
    </section>
  );
}

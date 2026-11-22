import { useState, type ReactNode } from 'react';
import type { Port, Value } from '../../lib/logic/circuit';
import { messageById } from '../../lib/logic/content';
import type { Diagnostic } from '../../lib/logic/diagnose';
import type { Citation } from '../../schemas';
import { CardBody } from '../mcu/CardBody';
import { Segmented } from '../Segmented';

export type LogicTab = 'io' | 'waves' | 'messages' | 'compare' | 'fpga';

const binary = (v: Value, bits: number) =>
  v === null ? 'x'.repeat(bits) : v.toString(2).padStart(bits, '0');

/** The module's inputs (switches and number boxes) and outputs (lamps and numbers). */
function Ports({
  ports,
  values,
  onSet,
}: {
  ports: Port[];
  values: Record<string, Value>;
  onSet: (net: string, v: number) => void;
}) {
  const row = (p: Port, control: ReactNode) => (
    <li key={p.id} className={`logic-port logic-port-${p.dir}`}>
      <span className="logic-port-name mono">{p.net}</span>
      {control}
      {p.bits > 1 && (
        <span className="muted mono logic-port-bin">{binary(values[p.net] ?? null, p.bits)}</span>
      )}
    </li>
  );
  const inputs = ports.filter((p) => p.dir === 'in');
  const outputs = ports.filter((p) => p.dir === 'out');
  return (
    <div className="logic-ports">
      <section aria-labelledby="logic-inputs-title">
        <h3 id="logic-inputs-title">Inputs</h3>
        {inputs.length === 0 ? (
          <p className="muted">This module has no inputs.</p>
        ) : (
          <ul>
            {inputs.map((p) =>
              p.clock
                ? row(
                    p,
                    <span className="muted">
                      Driven by the clock: <span className="mono">{values[p.net] ?? 'x'}</span>
                    </span>,
                  )
                : p.bits === 1
                  ? row(
                      p,
                      <button
                        type="button"
                        className="logic-switch"
                        aria-pressed={values[p.net] === 1}
                        aria-label={`${p.net}: ${values[p.net] === 1 ? 1 : 0}`}
                        onClick={() => onSet(p.net, values[p.net] === 1 ? 0 : 1)}
                      >
                        {values[p.net] === 1 ? '1' : '0'}
                      </button>,
                    )
                  : row(
                      p,
                      <input
                        type="number"
                        className="logic-number mono"
                        aria-label={`${p.net} (0 to ${2 ** p.bits - 1})`}
                        min={0}
                        max={2 ** p.bits - 1}
                        value={values[p.net] ?? 0}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (Number.isFinite(n)) onSet(p.net, n);
                        }}
                      />,
                    ),
            )}
          </ul>
        )}
      </section>
      <section aria-labelledby="logic-outputs-title">
        <h3 id="logic-outputs-title">Outputs</h3>
        {Object.values(values).some((v) => v === null) && (
          <p className="muted logic-x-note">
            <span className="mono">x</span> is not known yet. Set reset to 1 and step the clock.
          </p>
        )}
        <ul>
          {outputs.map((p) =>
            row(
              p,
              p.bits === 1 ? (
                <span className={`logic-lamp${values[p.net] === 1 ? ' on' : ''}`}>
                  <span className="logic-lamp-dot" aria-hidden="true" />
                  <span className="mono">{values[p.net] ?? 'x'}</span>
                </span>
              ) : (
                <span className="mono logic-value">{values[p.net] ?? 'x'}</span>
              ),
            ),
          )}
        </ul>
      </section>
    </div>
  );
}

/** What the build said: plain English where the lab knows the mistake, and Yosys's words. */
function Messages({
  diagnostics,
  onGoToLine,
  onOpenCitation,
}: {
  diagnostics: Diagnostic[];
  onGoToLine: (line: number) => void;
  onOpenCitation: (c: Citation) => void;
}) {
  if (!diagnostics.length) return <p className="muted">No messages from the last build.</p>;
  const label = { error: 'Error', warning: 'Warning', note: 'Note' };
  return (
    <ol className="logic-messages">
      {diagnostics.map((d, i) => {
        const m = d.message ? messageById.get(d.message) : undefined;
        return (
          <li key={i} className={`logic-message logic-message-${d.severity}`}>
            <h3>
              <span className="logic-message-kind">{label[d.severity]}</span>
              {d.line && (
                <>
                  {' '}
                  <button type="button" className="inline-link" onClick={() => onGoToLine(d.line!)}>
                    line {d.line}
                  </button>
                </>
              )}
              {m ? `: ${m.title}` : ''}
            </h3>
            {m && (
              <CardBody body={m.body} citations={m.citations} onOpenCitation={onOpenCitation} />
            )}
            <details open={!m}>
              <summary>
                {d.severity === 'note' && !d.message ? 'Details' : 'What Yosys said'}
              </summary>
              <pre className="logic-yosys mono">{d.text}</pre>
            </details>
          </li>
        );
      })}
    </ol>
  );
}

export function LogicStrip({
  tab,
  onTab,
  ports,
  values,
  onSet,
  waves,
  diagnostics,
  onGoToLine,
  onOpenCitation,
  compare,
  fpga,
}: {
  /** The "On an FPGA" tab's content. */
  fpga?: ReactNode;
  /** A lesson's comparison with the real block; the tab shows only in lessons. */
  compare?: ReactNode;
  tab: LogicTab;
  onTab: (t: LogicTab) => void;
  ports: Port[];
  values: Record<string, Value>;
  onSet: (net: string, v: number) => void;
  waves: ReactNode;
  diagnostics: Diagnostic[];
  onGoToLine: (line: number) => void;
  onOpenCitation: (c: Citation) => void;
}) {
  const [open, setOpen] = useState(true);
  const errors = diagnostics.filter((d) => d.severity !== 'note').length;
  return (
    <section
      className={`sim-strip logic-strip${open ? '' : ' closed'}${open && tab === 'fpga' ? ' tall' : ''}`}
      aria-label="Inputs and outputs, waveforms and messages"
    >
      <div className="sim-strip-bar">
        <Segmented
          label="Show"
          options={[
            { value: 'io', label: 'Inputs and outputs' },
            { value: 'waves', label: 'Waveforms' },
            { value: 'messages' as LogicTab, label: errors ? `Messages (${errors})` : 'Messages' },
            ...(compare ? [{ value: 'compare' as LogicTab, label: 'Compare' }] : []),
            ...(fpga ? [{ value: 'fpga' as LogicTab, label: 'On an FPGA' }] : []),
          ]}
          value={tab}
          onChange={(t) => {
            onTab(t);
            setOpen(true);
          }}
        />
        <button
          type="button"
          className="inline-link"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Hide' : 'Show'}
        </button>
      </div>
      {open && (
        <div className="logic-strip-body">
          {tab === 'io' &&
            (ports.length ? (
              <Ports ports={ports} values={values} onSet={onSet} />
            ) : (
              <p className="muted">Build a module to set its inputs here.</p>
            ))}
          {tab === 'waves' && waves}
          {tab === 'compare' && compare}
          {tab === 'fpga' && fpga}
          {tab === 'messages' && (
            <Messages
              diagnostics={diagnostics}
              onGoToLine={onGoToLine}
              onOpenCitation={onOpenCitation}
            />
          )}
        </div>
      )}
    </section>
  );
}

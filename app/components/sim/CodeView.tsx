import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { formatSimTime } from '../../lib/sim/format';
import { useLab } from '../../lib/lab';
import { useSimLink } from '../../lib/sim/params';
import { vectorByName } from '../../lib/sim/vectors';
import type { AnyCitation, Citation } from '../../schemas';
import { Sources } from '../mcu/CardBody';
import { useSim, useSimStatus } from './simContext';

/** "line:14" → "line 14"; an event name stays as it is. */
const stopLabel = (at: string) => (at.startsWith('line:') ? `line ${at.slice(5)}` : at);

/** What the Code tab shows: a demo, or the learner's own compiled sketch. */
export interface ShownProgram {
  title: string;
  source: string;
  /** Line table from the build: [byte address, line]. */
  lines: [number, number][];
  summary?: string;
  citations?: AnyCitation[];
  /** The compiled program, offered as a download (for the learner's own sketch). */
  hex?: string;
}

/** What the chip did between the last two stops: registers, pins and interrupt routines. */
export function LineDid() {
  const status = useSimStatus();
  const simLink = useSimLink();
  const lab = useLab();
  const chipPath = `${lab.base}/chip/${lab.chipId}`;
  const stop = status.lastStop;
  return (
    <>
      {stop && (
        <section className="line-did" aria-labelledby="line-did-title" aria-live="polite">
          <h3 id="line-did-title">
            Stopped at {stopLabel(stop.at)}, {formatSimTime(stop.elapsedMs)} after the last stop
          </h3>
          {stop.registers.length + stop.pins.length + stop.events.length === 0 ? (
            <p className="muted">No register, pin or interrupt changed.</p>
          ) : (
            <ul>
              {stop.registers.map((r) => (
                <li key={r.id}>
                  <Link className="inline-link mono" to={simLink(`${chipPath}?register=${r.id}`)}>
                    {r.name}
                  </Link>{' '}
                  <span className="mono">
                    {r.from} → {r.to}
                  </span>
                  {r.fields.length > 0 && (
                    <span className="muted">
                      {' '}
                      (
                      {r.fields.map((f, j) => (
                        <span key={f.name}>
                          {j > 0 && ', '}
                          <span className="mono">{f.name}</span> {f.from} → {f.to}
                        </span>
                      ))}
                      )
                    </span>
                  )}
                </li>
              ))}
              {stop.pins.map((p) => (
                <li key={p.name}>
                  <span className="mono">{p.name}</span> {p.from} → {p.to}
                </li>
              ))}
              {stop.events.map((e) => {
                const v = vectorByName.get(e.name);
                return (
                  <li key={e.name}>
                    {v ? (
                      <Link
                        className="inline-link mono"
                        to={simLink(`${chipPath}?block=${v.block}`)}
                      >
                        {e.name}
                      </Link>
                    ) : (
                      <span className="mono">{e.name}</span>
                    )}{' '}
                    routine ran ×{e.count}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

/**
 * A read-only program (the Pico's demos, any demo during a tour) with line-by-line control: the line the chip last reached is highlighted,
 * line numbers set breakpoints, "Step line" runs to the next line, and the box above the code
 * says what the chip did between the last two stops. On the Uno, outside tours, the Code tab is
 * the editor instead (`ProgramEditor`); `note` says why this one can't be edited.
 */
export function CodeView({
  sketch,
  note,
  onOpenCitation,
}: {
  sketch: ShownProgram;
  note?: string;
  onOpenCitation: (c: Citation) => void;
}) {
  const sim = useSim();
  const status = useSimStatus();
  const current = useRef<HTMLLIElement>(null);
  const stoppable = new Set(sketch.lines.map(([, line]) => line));
  const lines = sketch.source.replace(/\n$/, '').split('\n');

  // Keep the current line in view as the program moves.
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' });
  }, [status.line]);

  return (
    <div className="sim-code">
      <div className="code-bar">
        <button
          type="button"
          className="button-secondary"
          disabled={!status.hasLines}
          onClick={sim.stepLine}
        >
          Step line
        </button>
        {sketch.hex && (
          <a
            className="inline-link"
            href={`data:text/plain;charset=utf-8,${encodeURIComponent(sketch.hex)}`}
            download="sketch.hex"
          >
            Download .hex
          </a>
        )}
        <span className="muted">
          Click a line number to stop there. Compiled with <span className="mono">-Og</span> for
          step-by-step viewing.
          {note && ` ${note}`}
        </span>
      </div>

      <LineDid />

      <ol className="code-lines mono" aria-label={`Source of ${sketch.title}`}>
        {lines.map((text, i) => {
          const n = i + 1;
          const here = status.line === n;
          const bp = status.breakpoints.includes(n);
          return (
            <li
              key={n}
              ref={here ? current : undefined}
              className={`${here ? 'current' : ''}${bp ? ' breakpoint' : ''}`}
              aria-current={here ? 'step' : undefined}
            >
              {stoppable.has(n) ? (
                <button
                  type="button"
                  className="code-gutter"
                  aria-pressed={bp}
                  aria-label={`Breakpoint on line ${n}`}
                  onClick={() => sim.toggleBreakpoint(n)}
                >
                  {n}
                </button>
              ) : (
                <span className="code-gutter" aria-hidden="true">
                  {n}
                </span>
              )}
              <span className="code-text">{text || ' '}</span>
            </li>
          );
        })}
      </ol>

      {sketch.summary && <p className="sim-code-summary">{sketch.summary}</p>}
      {sketch.citations && <Sources citations={sketch.citations} onOpenCitation={onOpenCitation} />}
    </div>
  );
}

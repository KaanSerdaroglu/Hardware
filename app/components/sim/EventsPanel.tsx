import { Link } from 'react-router';
import { formatSimTime } from '../../lib/sim/format';
import { useSimLink } from '../../lib/sim/params';
import { VECTOR_TABLE_CITATION, VECTORS, vectorByName } from '../../lib/sim/vectors';
import type { Citation } from '../../schemas';
import { Sources } from '../mcu/CardBody';
import { useSim, useSimStatus, useSimTrace } from './simContext';

const rate = (n: number) => (n === 0 ? '–' : n >= 10 ? Math.round(n).toString() : n.toFixed(1));

/**
 * What the chip has been doing: how often each interrupt flag is raised (and its routine runs),
 * the latest register and pin changes, and "pause on" to stop at the next event of a kind.
 */
export function EventsPanel({ onOpenCitation }: { onOpenCitation: (c: Citation) => void }) {
  const sim = useSim();
  const status = useSimStatus();
  const trace = useSimTrace();
  const simLink = useSimLink();
  if (!trace) return null;
  const rates = trace.rates();

  return (
    <div className="sim-events">
      <div className="pause-on">
        <label>
          Pause on{' '}
          <select
            value={status.pauseOn ?? ''}
            onChange={(e) => sim.setPauseOn(e.target.value || null)}
          >
            <option value="">Nothing</option>
            {VECTORS.map((v) => (
              <option key={v.name} value={v.name}>
                {v.name}: {v.label}
              </option>
            ))}
          </select>
        </label>
        <span className="muted" aria-live="polite">
          {status.pauseOn
            ? `Waiting for the next ${status.pauseOn}.`
            : status.pausedOn
              ? `Paused on ${status.pausedOn.event} at ${formatSimTime(status.pausedOn.timeMs)}. Run to go on.`
              : ''}
        </span>
      </div>

      <table className="events-table">
        <caption className="visually-hidden">Interrupt events in the last second</caption>
        <thead>
          <tr>
            <th scope="col">Event</th>
            <th scope="col">Block</th>
            <th scope="col" className="num">
              Flag raised per second
            </th>
            <th scope="col" className="num">
              Routine runs per second
            </th>
          </tr>
        </thead>
        <tbody>
          {rates.length === 0 && (
            <tr>
              <td colSpan={4} className="muted">
                No interrupt flags raised in the last second.
              </td>
            </tr>
          )}
          {rates.map((r) => {
            const v = vectorByName.get(r.name);
            return (
              <tr key={r.name}>
                <td>
                  <span className="mono">{r.name}</span> <span className="muted">{v?.label}</span>
                </td>
                <td>
                  {v && (
                    <Link
                      className="inline-link"
                      to={simLink(`/mcu/chip/atmega328p?block=${v.block}`)}
                    >
                      {v.block}
                    </Link>
                  )}
                </td>
                <td className="num mono">{rate(r.flags)}</td>
                <td className="num mono">{rate(r.entered)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h3 className="events-heading">Recent changes</h3>
      <ol className="change-list">
        {trace.changes.length === 0 && <li className="muted">Nothing has changed yet.</li>}
        {trace.changes.map((c) => (
          <li key={c.key}>
            <span className="mono change-label">{c.label}</span>
            <span className="mono">
              {c.from} → {c.to}
            </span>
            {c.count > 1 && <span className="muted"> ×{c.count}</span>}
            <span className="muted change-time">{formatSimTime(c.lastMs)}</span>
          </li>
        ))}
      </ol>

      <Sources citations={[VECTOR_TABLE_CITATION]} onOpenCitation={onOpenCitation} />
    </div>
  );
}

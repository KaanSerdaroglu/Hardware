import { useState } from 'react';
import { HISTORY_SAMPLES, type Port, type Sample, type Value } from '../../lib/logic/circuit';
import { WaveDraw } from './WaveDraw';

/** The time axis never shows fewer than this many slots, so a fresh recording is not stretched. */
const MIN_SLOTS = 16;

const show = (v: Value) => (v === null ? 'x' : String(v));

/**
 * Every port over the last 64 clock ticks (or input changes, for a module with no clock), and
 * the same samples as a table for reading exact values.
 */
export function LogicWaves({ ports, samples }: { ports: Port[]; samples: Sample[] }) {
  const [asTable, setAsTable] = useState(false);
  if (!samples.length) return <p className="muted">Build a module to see its signals here.</p>;
  const last = samples.at(-1)!;
  // The axis grows with the recording until it holds the whole history, then scrolls.
  const slots = Math.min(HISTORY_SAMPLES, Math.max(MIN_SLOTS, samples.length));
  const clocked = ports.some((p) => p.clock);
  return (
    <div className="analyser logic-waves">
      <div className="analyser-bar">
        <span className="muted">
          {clocked
            ? `Last ${Math.min(64, Math.ceil(samples.length / 2))} clock ticks`
            : `Last ${samples.length} changes`}
        </span>
        <button
          type="button"
          className="inline-link"
          aria-pressed={asTable}
          onClick={() => setAsTable(!asTable)}
        >
          Show as a table
        </button>
      </div>
      {asTable ? (
        <div className="logic-wave-table" tabIndex={0} role="region" aria-label="Signal values">
          <table>
            <thead>
              <tr>
                <th scope="col">{clocked ? 'Half tick' : 'Step'}</th>
                {ports.map((p) => (
                  <th key={p.id} scope="col" className="mono">
                    {p.net}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {samples.slice(-32).map((s) => (
                <tr key={s.half}>
                  <th scope="row" className="mono">
                    {s.half}
                  </th>
                  {ports.map((p) => (
                    <td key={p.id} className="mono">
                      {show(s.values[p.net] ?? null)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="analyser-rows">
          {ports.map((p) => (
            <li key={p.id} className="analyser-row logic-wave-row">
              <span className="analyser-name mono">{p.net}</span>
              <div className="analyser-wave">
                <WaveDraw
                  values={samples.map((x) => x.values[p.net] ?? null)}
                  bits={p.bits}
                  slots={slots}
                />
              </div>
              <span className="analyser-stats mono">{show(last.values[p.net] ?? null)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

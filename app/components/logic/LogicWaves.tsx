import { useState } from 'react';
import { HISTORY_SAMPLES, type Port, type Sample, type Value } from '../../lib/logic/circuit';

const ROW_H = 26;
const W = HISTORY_SAMPLES * 8;
/** The time axis never shows fewer than this many slots, so a fresh recording is not stretched. */
const MIN_SLOTS = 16;

const show = (v: Value) => (v === null ? 'x' : String(v));

/** One signal over the recorded samples: a line for one bit, a band with values for a bus. */
function Wave({
  port,
  samples,
  start,
  slots,
}: {
  port: Port;
  samples: Sample[];
  start: number;
  slots: number;
}) {
  const x = (half: number) => ((half - start) / slots) * W;
  const spans = samples.map((s, i) => ({
    from: x(s.half),
    to: i + 1 < samples.length ? x(samples[i + 1]!.half) : x(s.half + 1),
    v: s.values[port.net] ?? null,
  }));
  if (port.bits === 1) {
    let line = '';
    let unknown = '';
    let prevY: number | null = null;
    for (const s of spans) {
      if (s.v === null) {
        unknown += `M${s.from} ${ROW_H / 2}H${s.to}`;
        prevY = null;
        continue;
      }
      const y = s.v ? 4 : ROW_H - 4;
      line += prevY === null ? `M${s.from} ${y}` : prevY !== y ? `V${y}` : '';
      line += `H${s.to}`;
      prevY = y;
    }
    return (
      <svg
        className="wave"
        viewBox={`0 0 ${W} ${ROW_H}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path className="wave-line" d={line} vectorEffect="non-scaling-stroke" />
        <path className="wave-x" d={unknown} vectorEffect="non-scaling-stroke" />
      </svg>
    );
  }
  // A bus: one band per value, with the value written in it when there is room.
  const merged: typeof spans = [];
  for (const s of spans) {
    const last = merged.at(-1);
    if (last && last.v === s.v) last.to = s.to;
    else merged.push({ ...s });
  }
  // The drawing stretches to the row's width, so the values are text laid over it.
  return (
    <>
      <svg
        className="wave wave-bus"
        viewBox={`0 0 ${W} ${ROW_H}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {merged.map((s, i) => (
          <path
            key={i}
            className={s.v === null ? 'wave-x' : 'wave-line'}
            d={`M${s.from + 2} 4H${s.to - 2}L${s.to} ${ROW_H / 2}L${s.to - 2} ${ROW_H - 4}H${s.from + 2}L${s.from} ${ROW_H / 2}Z`}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {merged.map((s, i) => (
        <span
          key={i}
          className="wave-value mono"
          aria-hidden="true"
          style={{ left: `${(s.from / W) * 100}%`, width: `${((s.to - s.from) / W) * 100}%` }}
        >
          {show(s.v)}
        </span>
      ))}
    </>
  );
}

/**
 * Every port over the last 64 clock ticks (or input changes, for a module with no clock), and
 * the same samples as a table for reading exact values.
 */
export function LogicWaves({ ports, samples }: { ports: Port[]; samples: Sample[] }) {
  const [asTable, setAsTable] = useState(false);
  if (!samples.length) return <p className="muted">Build a module to see its signals here.</p>;
  const last = samples.at(-1)!;
  // The axis grows with the recording until it holds the whole history, then scrolls.
  const start = samples[0]!.half;
  const slots = Math.min(HISTORY_SAMPLES, Math.max(MIN_SLOTS, last.half + 1 - start));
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
                <Wave port={p} samples={samples} start={start} slots={slots} />
              </div>
              <span className="analyser-stats mono">{show(last.values[p.net] ?? null)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

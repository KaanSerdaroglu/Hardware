import { useState, type PointerEvent } from 'react';
import { HISTORY_MS, waveStats, type WaveSlice } from '../../lib/sim/trace';
import { CLOCK_HZ } from '../../lib/sim/constants';
import { formatSimTime } from '../../lib/sim/format';
import { arduinoLabelOf } from '../../lib/sim/unoPins';
import { Segmented } from '../Segmented';
import { useSim, useSimStatus, useSimTrace } from './simContext';

const WINDOWS = [
  { value: '1', label: '1 ms', ms: 1 },
  { value: '10', label: '10 ms', ms: 10 },
  { value: '100', label: '100 ms', ms: 100 },
  { value: '1000', label: '1 s', ms: 1000 },
  { value: '5000', label: '5 s', ms: 5000 },
];
const COLUMNS = 600;
const ROW_H = 26;

/** Each screen column of a waveform: low, high, both (changed within the column) or unknown. */
type Column = 0 | 1 | 2 | 3;
const LOW = 0;
const HIGH = 1;
const BOTH = 2;
const NONE = 3;

/** Folds a waveform into columns, so a signal with thousands of edges costs the same to draw. */
function columns(slices: WaveSlice[], from: number, to: number): Column[] {
  const cols = new Array<Column>(COLUMNS).fill(NONE);
  const per = (to - from) / COLUMNS;
  const mark = (a: number, b: number, level: Column) => {
    const i0 = Math.max(0, Math.floor((a - from) / per));
    const i1 = Math.min(COLUMNS - 1, Math.floor((b - from - 1e-9) / per));
    for (let i = i0; i <= i1; i++) cols[i] = cols[i] === NONE || cols[i] === level ? level : BOTH;
  };
  for (const s of slices) {
    if (s.to <= from || s.from >= to) continue;
    if (s.band !== undefined) {
      mark(Math.max(s.from, from), Math.min(s.to, to), BOTH);
      continue;
    }
    let level = s.start;
    let at = s.from;
    for (const t of [...s.times, s.to]) {
      const a = Math.max(at, from);
      const b = Math.min(t, to);
      if (b > a) mark(a, b, level ? HIGH : LOW);
      level = !level;
      at = t;
    }
  }
  return cols;
}

function levelAt(slices: WaveSlice[], cycle: number): boolean | undefined {
  const s = slices.find((x) => x.from <= cycle && cycle <= x.to);
  if (!s || s.band !== undefined) return undefined;
  let level = s.start;
  for (const t of s.times) {
    if (t > cycle) break;
    level = !level;
  }
  return level;
}

function Wave({ cols }: { cols: Column[] }) {
  // One path for the line and one for the shaded "too fast to draw" bands.
  let line = '';
  let band = '';
  const yOf = (c: Column) => (c === HIGH ? 3 : ROW_H - 3);
  let prev: Column = NONE;
  cols.forEach((c, i) => {
    if (c === NONE) {
      prev = NONE;
      return;
    }
    if (c === BOTH) {
      band += `M${i} 3H${i + 1}V${ROW_H - 3}H${i}Z`;
      prev = BOTH;
      return;
    }
    const y = yOf(c);
    if (prev === NONE || prev === BOTH) line += `M${i} ${y}`;
    else if (prev !== c) line += `V${y}`;
    line += `H${i + 1}`;
    prev = c;
  });
  return (
    <svg
      className="wave"
      viewBox={`0 0 ${COLUMNS} ${ROW_H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path className="wave-band" d={band} />
      <path className="wave-line" d={line} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const hz = (f: number | null) =>
  f === null ? '' : f >= 1000 ? `${(f / 1000).toFixed(2)} kHz` : `${f.toFixed(f >= 10 ? 1 : 2)} Hz`;

/**
 * The logic analyser: the last few seconds of the watched pins, drawn from every recorded edge,
 * with a hover cursor and each pin's measured frequency and duty cycle.
 */
export function LogicAnalyser() {
  const sim = useSim();
  const status = useSimStatus();
  const trace = useSimTrace();
  const [windowMs, setWindowMs] = useState('1000');
  const [backMs, setBackMs] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null);
  if (!trace) return null;

  const span = Number(windowMs);
  const latest = (trace.timeMs / 1000) * CLOCK_HZ;
  const back = status.running ? 0 : Math.min(backMs, Math.max(0, HISTORY_MS - span));
  const to = latest - (back / 1000) * CLOCK_HZ;
  const from = to - (span / 1000) * CLOCK_HZ;
  const cursorCycle = cursor === null ? null : from + cursor * (to - from);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    setCursor(x >= 0 && x <= 1 ? x : null);
  };

  return (
    <div className="analyser">
      <div className="analyser-bar">
        <Segmented
          label="Time window"
          options={WINDOWS}
          value={windowMs}
          onChange={(v) => {
            setWindowMs(v);
            setBackMs(0);
          }}
        />
        {!status.running && HISTORY_MS > span && (
          <label className="analyser-back">
            <span>Look back</span>
            <input
              type="range"
              min={0}
              max={HISTORY_MS - span}
              step={span / 10}
              value={back}
              onChange={(e) => setBackMs(Number(e.target.value))}
            />
          </label>
        )}
        <span className="muted mono analyser-time">
          {cursorCycle === null
            ? `${formatSimTime(Math.max(0, (from / CLOCK_HZ) * 1000))} to ${formatSimTime((to / CLOCK_HZ) * 1000)}`
            : formatSimTime((cursorCycle / CLOCK_HZ) * 1000)}
        </span>
      </div>

      {status.watched.length === 0 ? (
        <p className="muted analyser-empty">
          No pins yet. Open a pin on the board or the chip and choose “Add to logic analyser”.
        </p>
      ) : (
        <ul className="analyser-rows">
          {status.watched.map((pin) => {
            const slices = trace.wave(pin);
            const stats = waveStats(slices, Math.max(0, from), to);
            const level = cursorCycle === null ? undefined : levelAt(slices, cursorCycle);
            const label = arduinoLabelOf.get(pin);
            return (
              <li key={pin} className="analyser-row">
                <span className="analyser-name">
                  <span className="mono">{pin}</span>
                  {label && <span className="muted"> {label}</span>}
                </span>
                <div
                  className="analyser-wave"
                  onPointerMove={move}
                  onPointerLeave={() => setCursor(null)}
                >
                  <Wave cols={columns(slices, from, to)} />
                  {cursor !== null && (
                    <span className="analyser-cursor" style={{ left: `${cursor * 100}%` }} />
                  )}
                </div>
                <span className="analyser-stats mono">
                  {cursorCycle !== null
                    ? level === undefined
                      ? '–'
                      : level
                        ? '1'
                        : '0'
                    : [hz(stats.hz), `${Math.round(stats.duty * 100)} %`]
                        .filter(Boolean)
                        .join(', ')}
                </span>
                <button
                  type="button"
                  className="inline-link analyser-remove"
                  onClick={() => sim.unwatch(pin)}
                  aria-label={`Remove ${pin} from the logic analyser`}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

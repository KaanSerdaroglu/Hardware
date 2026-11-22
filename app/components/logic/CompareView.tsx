import { useState } from 'react';
import type { Comparison, LessonKind } from '../../lib/logic/lessons/compare';
import type { CompareOutcome } from '../../lib/logic/lessons/runner';
import { WaveDraw } from './WaveDraw';

/** Ticks shown at a time; a slider moves through the rest of the window. */
const VIEW = 32;

const BITS: Record<string, number> = { count: 8, duty: 8 };

/** What the chip side of a window is, in a sentence. */
function chipContext(kind: LessonKind, c: Comparison) {
  const at = `${c.chip.atMs.toFixed(c.chip.atMs < 10 ? 3 : 1)} ms`;
  if (kind === 'timer0-count')
    return `Timer0 in Blink from ${at}: TCNT0 and the TOV0 flag, one tick per timer clock (64 CPU cycles, 4 µs).`;
  if (kind === 'timer0-pwm')
    return `Timer0 in Fade from ${at}, with OCR0A at ${c.chip.duty}: pin 6 (OC0A), one tick per timer clock (4 µs).`;
  const ch = c.chip.byte !== undefined ? String.fromCharCode(c.chip.byte) : '';
  return `The SPI block sending 0x${(c.chip.byte ?? 0).toString(16).padStart(2, '0')} ("${ch}") at ${at}. Drawn from the byte and the SPI settings: the simulator times the transfer but does not move the SCK and MOSI pins. One tick is half an SCK period.`;
}

export function CompareView({
  kind,
  outcome,
  busy,
  error,
}: {
  kind: LessonKind;
  outcome: CompareOutcome | null;
  busy: boolean;
  error: string | null;
}) {
  // null: start a little before the first difference (or at the beginning).
  const [start, setStart] = useState<number | null>(null);
  if (error)
    return <p className="logic-compare-verdict fail">The comparison could not run: {error}</p>;
  if (busy) return <p className="muted">Running the chip and your circuit…</p>;
  if (!outcome)
    return (
      <p className="muted">
        Build your module, then press Compare to line it up with the real block.
      </p>
    );
  if (outcome.kind === 'ports')
    return (
      <div className="logic-compare-verdict fail">
        <p>The lab cannot line this module up with the chip yet:</p>
        <ul>
          {outcome.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
    );

  const c = outcome.comparison;
  const total = c.chip.rows.length;
  const first = c.differences[0];
  const view = Math.min(VIEW, total);
  const from = Math.max(0, Math.min(total - view, start ?? (first ? first.tick - 8 : 0)));
  const ticks = total - c.from;
  const bits = (s: string) => BITS[s] ?? 1;

  return (
    <div className="logic-compare">
      <p className={`logic-compare-verdict ${c.match ? 'pass' : 'fail'}`} role="status">
        {c.match
          ? `Matches the chip for all ${ticks} ticks.`
          : `Differs at tick ${first!.tick}: ${first!.signal} is ${first!.yours ?? 'x'} here, ${first!.chip} on the chip. ${c.differences.length} differences in ${ticks} ticks.`}
      </p>
      <p className="muted logic-compare-context">{chipContext(kind, c)}</p>
      {total > view && (
        <label className="analyser-back">
          <span>
            Ticks {from} to {from + view - 1}
          </span>
          <input
            type="range"
            min={0}
            max={total - view}
            step={1}
            value={from}
            onChange={(e) => setStart(Number(e.target.value))}
          />
        </label>
      )}
      <ul className="analyser-rows">
        {c.signals.map((s) => {
          const marks = c.differences
            .filter((d) => d.signal === s && d.tick >= from && d.tick < from + view)
            .map((d) => d.tick - from);
          const slice = (rows: Comparison['yours']) =>
            rows.slice(from, from + view).map((r) => r[s] ?? null);
          return [
            <li key={`${s}-yours`} className="analyser-row logic-wave-row">
              <span className="analyser-name">
                <span className="mono">{s}</span> <span className="muted">yours</span>
              </span>
              <div className="analyser-wave">
                <WaveDraw values={slice(c.yours)} bits={bits(s)} slots={view} marks={marks} />
              </div>
              <span className="analyser-stats mono" />
            </li>,
            <li key={`${s}-chip`} className="analyser-row logic-wave-row logic-compare-chip">
              <span className="analyser-name">
                <span className="mono">{s}</span> <span className="muted">chip</span>
              </span>
              <div className="analyser-wave">
                <WaveDraw values={slice(c.chip.rows)} bits={bits(s)} slots={view} marks={marks} />
              </div>
              <span className="analyser-stats mono" />
            </li>,
          ];
        })}
      </ul>
      {!c.match && (
        <details className="logic-compare-list">
          <summary>The first differences</summary>
          <table>
            <thead>
              <tr>
                <th scope="col">Tick</th>
                <th scope="col">Signal</th>
                <th scope="col">Yours</th>
                <th scope="col">Chip</th>
              </tr>
            </thead>
            <tbody>
              {c.differences.slice(0, 12).map((d) => (
                <tr key={`${d.tick}-${d.signal}`}>
                  <td className="mono">{d.tick}</td>
                  <td className="mono">{d.signal}</td>
                  <td className="mono">{d.yours ?? 'x'}</td>
                  <td className="mono">{d.chip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}

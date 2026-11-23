import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import { useSearchParams } from 'react-router';
import type { Speed } from '../../lib/sim/protocol';
import { formatSimTime } from '../../lib/sim/format';
import { loadMySketch, subscribeMySketch } from '../../lib/compile/mySketch';
import { useLab } from '../../lib/lab';
import { useSim, useSimStatus } from './simContext';

/** How fast the simulated chip runs compared with a real one. */
const SPEEDS: { value: string; label: string; speed: Speed }[] = [
  { value: '1', label: 'Real time (1×)', speed: 1 },
  { value: '0.1', label: 'Slow motion (0.1×)', speed: 0.1 },
  { value: '0.01', label: 'Very slow (0.01×)', speed: 0.01 },
  { value: 'max', label: 'As fast as possible', speed: 'max' },
];

const FILE_OPTION = '__file__';
const MINE_OPTION = '__mine__';

/**
 * Picks a sketch and drives the simulation. The chosen demo lives in the URL (?sketch=blink), so
 * a link opens straight into it; a .hex file of your own can't be linked, so it leaves the URL
 * alone.
 *
 * `lead` (the board switch) joins the sketch picker; `tail` (the Tours button) sits at the end.
 * When the stage is narrow (a small screen, or the right panel open beside a medium one) only
 * Run/Pause, the time and `tail` stay in the bar; the rest moves into the ⋯ menu.
 */
export function RunBar({ lead, tail }: { lead?: ReactNode; tail?: ReactNode } = {}) {
  const sim = useSim();
  const { sketches, sketchById, demoStart, canCompile, fileAccept } = useLab();
  const status = useSimStatus();
  const [params, setParams] = useSearchParams();
  const fileInput = useRef<HTMLInputElement>(null);
  const wanted = params.get('sketch');

  const mine = useSyncExternalStore(subscribeMySketch, loadMySketch);

  // The URL when the learner's own sketch was loaded: it keeps naming the demo the sketch
  // started from, which must not replace it; a different demo in the URL does.
  const urlOfSketch = useRef<string | null | undefined>(undefined);

  // A demo named in the URL starts when it isn't already the loaded one.
  useEffect(() => {
    const current = status.source;
    if (current?.kind === 'sketch') {
      if (urlOfSketch.current === undefined) urlOfSketch.current = wanted;
      if (wanted === urlOfSketch.current) return;
    } else urlOfSketch.current = undefined;
    const sketch = wanted ? sketchById.get(wanted) : undefined;
    if (!sketch?.hexUrl || status.loading) return;
    if (current?.kind === 'demo' && current.id === sketch.id) return;
    const { watched, analog } = demoStart(sketch);
    void sim.loadDemo(sketch.id, sketch.hexUrl, watched, analog, sketch.lines);
  }, [wanted, sim, status.source, status.loading, sketchById, demoStart]);

  const source = status.source;
  // My sketch open in the editor shows as My sketch, even before it runs.
  const selected = status.editing
    ? MINE_OPTION
    : source?.kind === 'file'
      ? FILE_OPTION
      : source?.kind === 'sketch'
        ? MINE_OPTION
        : (source?.id ?? wanted ?? '');

  const choose = (e: ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    if (value === FILE_OPTION) {
      fileInput.current?.click();
      return;
    }
    if (value === MINE_OPTION) {
      // Opens the editor; the sketch runs once it is compiled.
      sim.setEditing(true);
      return;
    }
    const sketch = sketchById.get(value);
    // Leaving My sketch in the editor for a demo: back to the demo's code (and the demo itself,
    // if it is the one running already).
    if (status.editing) sim.setEditing(false);
    // From the learner's own sketch, the demo loads here: the URL may already name it.
    if (source?.kind === 'sketch' && sketch?.hexUrl) {
      const { watched, analog } = demoStart(sketch);
      void sim.loadDemo(sketch.id, sketch.hexUrl, watched, analog, sketch.lines);
    }
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('sketch', value);
      return next;
    });
  };

  const openFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('sketch');
      return next;
    });
    void sim.loadFile(file);
  };

  const [more, setMore] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  // The ⋯ menu closes on Escape or a click outside the bar.
  useEffect(() => {
    if (!more) return;
    const away = (e: PointerEvent) => {
      if (!bar.current?.contains(e.target as Node)) setMore(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      setMore(false);
      bar.current?.querySelector<HTMLButtonElement>('.run-more')?.focus();
    };
    document.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', key, true);
    };
  }, [more]);

  const loaded = !!status.source;
  const state = status.error
    ? 'error'
    : status.loading
      ? 'loading'
      : !loaded
        ? 'idle'
        : status.running
          ? 'running'
          : 'paused';
  const speed = SPEEDS.find((s) => s.speed === status.speed)?.value ?? '1';

  return (
    <div ref={bar} className="run-bar" role="group" aria-label="Simulation">
      <button
        type="button"
        className="run-play"
        disabled={!loaded}
        onClick={status.running ? sim.pause : sim.run}
      >
        {status.running ? 'Pause' : 'Run'}
      </button>

      <div id="run-extra" className={`run-extra${more ? ' open' : ''}`}>
        {lead}
        <label className="run-sketch">
          <span className="visually-hidden">Sketch</span>
          <select value={selected} onChange={choose}>
            {!loaded && <option value="">Pick a sketch…</option>}
            {sketches.map((s) => (
              <option key={s.id} value={s.id} disabled={!s.hexUrl}>
                {s.title}
              </option>
            ))}
            {canCompile && (mine || source?.kind === 'sketch' || status.editing) && (
              <option value={MINE_OPTION}>My sketch</option>
            )}
            <option value={FILE_OPTION}>
              {status.source?.kind === 'file' ? status.source.name : 'Your own .hex file…'}
            </option>
          </select>
        </label>
        <div className="run-buttons">
          <button type="button" disabled={!loaded} onClick={sim.reset}>
            Reset
          </button>
          <button
            type="button"
            disabled={!loaded}
            onClick={() => sim.step('instruction')}
            title="Run one instruction"
          >
            Step
          </button>
          <button
            type="button"
            disabled={!loaded}
            onClick={() => sim.step('ms')}
            title="Run one millisecond"
          >
            +1 ms
          </button>
        </div>
        <label className="run-speed">
          <span>Speed</span>
          <select
            value={speed}
            onChange={(e) => sim.setSpeed(SPEEDS.find((s) => s.value === e.target.value)!.speed)}
          >
            {SPEEDS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept={fileAccept}
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={openFile}
      />

      <p className={`run-status ${state}`} aria-live="polite">
        <span className="run-light" aria-hidden="true" />
        {status.error ? (
          <span className="run-error">{status.error}</span>
        ) : status.loading ? (
          'Loading…'
        ) : loaded ? (
          <>
            <span className="run-time mono">{formatSimTime(status.timeMs)}</span>
            <span className="muted run-word">{status.running ? ' running' : ' paused'}</span>
          </>
        ) : (
          <>
            <span className="muted run-hint-long">Pick a sketch to run it.</span>
            <span className="muted run-hint-short">Pick a sketch under ⋯</span>
          </>
        )}
      </p>
      {tail}
      <button
        type="button"
        className="run-more"
        aria-expanded={more}
        aria-controls="run-extra"
        aria-label="More simulation controls"
        onClick={() => setMore(!more)}
      >
        ⋯
      </button>
    </div>
  );
}

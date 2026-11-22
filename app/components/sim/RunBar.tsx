import { useEffect, useRef, useSyncExternalStore, type ChangeEvent } from 'react';
import { useSearchParams } from 'react-router';
import type { Speed } from '../../lib/sim/protocol';
import { formatSimTime } from '../../lib/sim/format';
import { loadMySketch, subscribeMySketch } from '../../lib/compile/mySketch';
import { useLab } from '../../lib/lab';
import { Segmented } from '../Segmented';
import { useSim, useSimStatus } from './simContext';

const SPEEDS: { value: string; label: string; speed: Speed }[] = [
  { value: '1', label: '1×', speed: 1 },
  { value: '0.1', label: '0.1×', speed: 0.1 },
  { value: '0.01', label: '0.01×', speed: 0.01 },
  { value: 'max', label: 'Max', speed: 'max' },
];

const FILE_OPTION = '__file__';
const MINE_OPTION = '__mine__';

/**
 * Picks a sketch and drives the simulation. The chosen demo lives in the URL (?sketch=blink), so
 * a link opens straight into it; a .hex file of your own can't be linked, so it leaves the URL
 * alone.
 */
export function RunBar() {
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
  const selected =
    source?.kind === 'file'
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

  const loaded = !!status.source;
  const speed = SPEEDS.find((s) => s.speed === status.speed)?.value ?? '1';

  return (
    <div className="run-bar" role="group" aria-label="Simulation">
      <label className="run-sketch">
        <span className="visually-hidden">Sketch</span>
        <select value={selected} onChange={choose}>
          {!loaded && <option value="">Pick a sketch…</option>}
          {sketches.map((s) => (
            <option key={s.id} value={s.id} disabled={!s.hexUrl}>
              {s.title}
            </option>
          ))}
          {canCompile && (mine || source?.kind === 'sketch') && (
            <option value={MINE_OPTION}>My sketch</option>
          )}
          <option value={FILE_OPTION}>
            {status.source?.kind === 'file' ? status.source.name : 'Your own .hex file…'}
          </option>
        </select>
      </label>
      <input
        ref={fileInput}
        type="file"
        accept={fileAccept}
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={openFile}
      />

      <div className="run-buttons">
        <button
          type="button"
          className="run-primary"
          disabled={!loaded}
          onClick={status.running ? sim.pause : sim.run}
        >
          {status.running ? 'Pause' : 'Run'}
        </button>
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

      <Segmented
        label="Speed"
        options={SPEEDS}
        value={speed}
        onChange={(v) => sim.setSpeed(SPEEDS.find((s) => s.value === v)!.speed)}
      />

      <p className="run-status" aria-live="polite">
        {status.error ? (
          <span className="run-error">{status.error}</span>
        ) : status.loading ? (
          'Loading…'
        ) : loaded ? (
          <>
            <span className="mono">{formatSimTime(status.timeMs)}</span>
            <span className="muted">{status.running ? ' running' : ' paused'}</span>
          </>
        ) : (
          <span className="muted">Pick a sketch to run it on the simulated chip.</span>
        )}
      </p>
    </div>
  );
}

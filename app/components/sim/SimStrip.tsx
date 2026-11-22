import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { loadMySketch, saveMySketch } from '../../lib/compile/mySketch';
import { useLab } from '../../lib/lab';
import type { Sketch } from '../../lib/sketches';
import type { Citation } from '../../schemas';
import { Segmented } from '../Segmented';
import { CodeView } from './CodeView';
import { EventsPanel } from './EventsPanel';
import { LogicAnalyser } from './LogicAnalyser';
import { useSim, useSimStatus } from './simContext';

// The editor (CodeMirror) and the compiler's client load when the learner first edits.
const SketchEditor = lazy(() =>
  import('./SketchEditor').then((m) => ({ default: m.SketchEditor })),
);

/**
 * The strip under the board: the serial monitor (what the sketch prints, and a box to send it
 * text) and the sketch's source code.
 */
export function SimStrip({ onOpenCitation }: { onOpenCitation: (c: Citation) => void }) {
  const sim = useSim();
  const status = useSimStatus();
  const tab = status.stripTab;
  const setTab = sim.setStripTab;
  const [open, setOpen] = useState(true);
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLPreElement>(null);
  const lab = useLab();
  const sketch = status.source?.kind === 'demo' ? lab.sketchById.get(status.source.id) : undefined;
  // The demo whose copy would replace a different sketch of the learner's, awaiting a choice.
  const [replacing, setReplacing] = useState<Sketch | null>(null);

  // Keep the newest output in view.
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [status.serial, tab, open]);

  if (!status.source) return null;

  /** Opens the editor: on a demo, with a copy of it (asking first if that replaces My sketch). */
  const edit = () => {
    const saved = loadMySketch();
    if (sketch && saved?.source !== sketch.source) {
      if (saved && saved.source.trim()) {
        setReplacing(sketch);
        return;
      }
      saveMySketch({ source: sketch.source, basedOn: sketch.id });
    }
    sim.setEditing(true);
  };
  const replaceWith = (demo: Sketch | null) => {
    if (demo) saveMySketch({ source: demo.source, basedOn: demo.id });
    setReplacing(null);
    sim.setEditing(true);
  };

  const send = (e: FormEvent) => {
    e.preventDefault();
    sim.sendSerial(`${draft}\n`);
    setDraft('');
  };

  return (
    <section
      className={`sim-strip${open ? '' : ' closed'}${open && tab === 'code' && status.editing ? ' editing' : ''}`}
      aria-label="Serial monitor, code, events and logic analyser"
    >
      <div className="sim-strip-bar">
        <Segmented
          label="Show"
          options={[
            { value: 'serial', label: 'Serial monitor' },
            { value: 'code', label: 'Code' },
            ...(lab.hasEvents ? [{ value: 'events' as const, label: 'Events' }] : []),
            { value: 'analyser', label: 'Logic analyser' },
          ]}
          value={tab}
          onChange={(t) => {
            setTab(t);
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

      {open && tab === 'serial' && (
        <div className="sim-serial">
          <pre ref={log} className="sim-serial-log" aria-label="Serial output" tabIndex={0}>
            {status.serial || (
              <span className="muted">Nothing received yet ({lab.baud} baud).</span>
            )}
          </pre>
          <form className="sim-serial-send" onSubmit={send}>
            <label className="visually-hidden" htmlFor="serial-send">
              Send to the sketch
            </label>
            <input
              id="serial-send"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Type and press Enter to send"
              autoComplete="off"
            />
            <button type="submit">Send</button>
          </form>
        </div>
      )}

      {open && tab === 'code' && status.editing && (
        <Suspense fallback={<p className="sim-code muted">Opening the editor…</p>}>
          <SketchEditor />
        </Suspense>
      )}
      {open && tab === 'code' && !status.editing && replacing && (
        <div className="sim-code">
          <div className="sim-replace" role="alertdialog" aria-labelledby="sim-replace-text">
            <p id="sim-replace-text">
              Your own sketch is kept in this browser. Editing {replacing.title} starts from a copy
              of it and replaces your sketch.
            </p>
            <div className="code-bar">
              <span className="run-buttons">
                <button
                  type="button"
                  className="run-primary"
                  onClick={() => replaceWith(replacing)}
                >
                  Edit a copy of {replacing.title}
                </button>
                <button type="button" onClick={() => replaceWith(null)}>
                  Open my sketch
                </button>
              </span>
              <button type="button" className="inline-link" onClick={() => setReplacing(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {open &&
        tab === 'code' &&
        !status.editing &&
        !replacing &&
        (sketch ? (
          <CodeView
            sketch={sketch}
            onEdit={lab.canCompile ? edit : undefined}
            onOpenCitation={onOpenCitation}
          />
        ) : status.source.kind === 'sketch' ? (
          <CodeView
            sketch={{
              title: 'My sketch',
              source: status.source.source,
              lines: status.source.lines,
              hex: status.source.hex,
            }}
            onEdit={edit}
            onOpenCitation={onOpenCitation}
          />
        ) : (
          <div className="sim-code">
            <p className="muted">
              No source code is available for{' '}
              {status.source.kind === 'file' ? status.source.name : 'this program'}: a .hex file
              only holds the compiled program.
            </p>
            <button type="button" className="button-secondary" onClick={edit}>
              Write a sketch
            </button>
          </div>
        ))}
      {open && tab === 'events' && lab.hasEvents && <EventsPanel onOpenCitation={onOpenCitation} />}
      {open && tab === 'analyser' && <LogicAnalyser />}
    </section>
  );
}

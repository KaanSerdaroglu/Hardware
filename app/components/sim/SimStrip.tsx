import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { EMPTY_SKETCH, loadMySketch } from '../../lib/compile/mySketch';
import { useLab } from '../../lib/lab';
import {
  DOCK_SIZES,
  getDockSize,
  openDock,
  saveDockTab,
  setDockSize,
  subscribeDock,
  toggleDock,
  type DockSize,
} from '../../lib/sim/dock';
import { isShortcut } from '../../lib/shortcuts';
import type { Citation } from '../../schemas';
import { Segmented } from '../Segmented';
import { useTour } from '../tour/tourContext';
import { CodeView, type ShownProgram } from './CodeView';
import type { EditedProgram } from './ProgramEditor';
import { EventsPanel } from './EventsPanel';
import { LogicAnalyser } from './LogicAnalyser';
import { useSim, useSimStatus } from './simContext';

// The editor (CodeMirror) loads with the Code tab; the read-only view stands in meanwhile. The
// compiler itself loads on the first save.
const ProgramEditor = lazy(() =>
  import('./ProgramEditor').then((m) => ({ default: m.ProgramEditor })),
);

const SIZE_TEXT: Record<DockSize, string> = {
  closed: 'hidden',
  mid: 'medium height',
  tall: 'tall',
};

/**
 * The panel under the board: the sketch's source code, the serial monitor (what the sketch
 * prints, and a box to send it text), the events and the logic analyser. Hidden, it is only a
 * Code button at the board's bottom right; open, it is medium or tall: drag its top edge (or use
 * its arrow keys) to resize it, and × or ` hides it.
 */
export function SimStrip({ onOpenCitation }: { onOpenCitation: (c: Citation) => void }) {
  const sim = useSim();
  const status = useSimStatus();
  const lab = useLab();
  const tour = useTour();
  const size = useSyncExternalStore(subscribeDock, getDockSize);
  const open = size !== 'closed';
  // The Events tab only exists on boards with an events log; fall back to Code elsewhere.
  const tab = status.stripTab === 'events' && !lab.hasEvents ? 'code' : status.stripTab;
  const setTab = (t: typeof tab) => {
    sim.setStripTab(t);
    saveDockTab(t);
    openDock();
  };
  const [draft, setDraft] = useState('');
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const strip = useRef<HTMLElement>(null);
  const log = useRef<HTMLPreElement>(null);
  const sketch = status.source?.kind === 'demo' ? lab.sketchById.get(status.source.id) : undefined;

  // Keep the newest output in view.
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [status.serial, tab, open]);

  // ` shows and hides the panel, except while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '`' || !isShortcut(e)) return;
      e.preventDefault();
      toggleDock();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Writing a sketch needs room: the editor opens the panel tall, for now.
  useEffect(() => {
    if (status.editing && getDockSize() !== 'tall') setDockSize('tall', false);
  }, [status.editing]);

  // A tour shows the code it talks about: each step opens a hidden panel to medium height, and
  // the end of the tour puts back the height the learner had before it.
  const tourId = tour?.tour.id ?? null;
  const stepKey = tour ? `${tour.tour.id}:${tour.stepNumber}` : null;
  const before = useRef<DockSize | null>(null);
  useEffect(() => {
    if (tourId) {
      if (before.current === null) before.current = getDockSize();
    } else if (before.current !== null) {
      setDockSize(before.current, false);
      before.current = null;
    }
  }, [tourId]);
  useEffect(() => {
    if (stepKey && getDockSize() === 'closed') setDockSize('mid', false);
  }, [stepKey, status.stripTab]);

  /** Dragging the top edge: follows the pointer, then settles on the nearest height. */
  const startDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const stage = strip.current?.parentElement;
    if (!stage || e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const box = stage.getBoundingClientRect();
    const heightAt = (y: number) => Math.min(Math.max(box.bottom - y, 40), box.height * 0.8);
    const move = (ev: PointerEvent) => setDragHeight(heightAt(ev.clientY));
    const end = (ev: PointerEvent) => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      const share = heightAt(ev.clientY) / box.height;
      setDragHeight(null);
      setDockSize(share < 0.16 ? 'closed' : share < 0.45 ? 'mid' : 'tall');
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };
  const resizeByKey = (e: ReactKeyboardEvent) => {
    const i = DOCK_SIZES.indexOf(size);
    const next =
      e.key === 'ArrowUp' ? i + 1 : e.key === 'ArrowDown' ? i - 1 : e.key === 'Home' ? 0 : -9;
    if (next === -9) return;
    e.preventDefault();
    setDockSize(DOCK_SIZES[Math.max(0, Math.min(DOCK_SIZES.length - 1, next))]!);
  };

  if (!status.source) return null;

  // What the Code tab shows. On boards that compile, outside tours, it is the editor: the demo
  // or My sketch that is running, or My sketch opened from the run bar (`editing`) before it runs.
  const canEdit = lab.canCompile && !tour;
  const mine = loadMySketch();
  const src = status.source;
  const program: EditedProgram | null = !canEdit
    ? null
    : status.editing
      ? {
          key: 'mine',
          title: 'My sketch',
          saved: mine?.source ?? EMPTY_SKETCH,
          running: false,
          lines: [],
          basedOn: mine?.basedOn ?? (sketch ? sketch.id : null),
        }
      : sketch
        ? {
            key: `demo:${sketch.id}`,
            title: sketch.title,
            saved: sketch.source,
            running: true,
            lines: sketch.lines,
            basedOn: sketch.id,
            summary: sketch.summary,
            citations: sketch.citations,
          }
        : src.kind === 'sketch'
          ? {
              key: 'mine',
              title: 'My sketch',
              saved: src.source,
              running: true,
              lines: src.lines,
              basedOn: src.basedOn,
              hex: src.hex,
            }
          : null;
  const shown: ShownProgram | null = sketch
    ? sketch
    : src.kind === 'sketch'
      ? { title: 'My sketch', source: src.source, lines: src.lines, hex: src.hex }
      : null;
  const why = tour
    ? 'Editing is off during a tour.'
    : lab.canCompile
      ? undefined
      : 'These programs are precompiled; editing them in the browser is not available yet.';

  const send = (e: FormEvent) => {
    e.preventDefault();
    sim.sendSerial(`${draft}\n`);
    setDraft('');
  };

  // Hidden, the panel is only a Code button at the board's bottom right.
  if (!open)
    return (
      <button
        type="button"
        className="board-reveal code-reveal"
        aria-expanded={false}
        title="Show the code (`)"
        onClick={() => {
          setTab('code');
          // Focus follows into the panel, on its Code tab.
          requestAnimationFrame(() =>
            document
              .querySelector<HTMLButtonElement>('.sim-strip-bar button[aria-pressed="true"]')
              ?.focus(),
          );
        }}
      >
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
          <path d="M7 6l-4 4 4 4M13 6l4 4-4 4" />
        </svg>
        Code
      </button>
    );

  return (
    <section
      ref={strip}
      className={`sim-strip size-${size}${dragHeight !== null ? ' dragging' : ''}`}
      style={dragHeight !== null ? { height: dragHeight } : undefined}
      aria-label="Code, serial monitor, events and logic analyser"
    >
      <div
        className="dock-handle"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Code panel height"
        aria-valuemin={0}
        aria-valuemax={2}
        aria-valuenow={DOCK_SIZES.indexOf(size)}
        aria-valuetext={SIZE_TEXT[size]}
        title="Drag to resize, or use the arrow keys"
        tabIndex={0}
        onPointerDown={startDrag}
        onKeyDown={resizeByKey}
      />
      <div className="sim-strip-bar">
        <Segmented
          label="Show"
          options={[
            { value: 'code', label: 'Code' },
            { value: 'serial', label: 'Serial monitor' },
            ...(lab.hasEvents ? [{ value: 'events' as const, label: 'Events' }] : []),
            { value: 'analyser', label: 'Logic analyser' },
          ]}
          value={tab}
          onChange={setTab}
        />
        <button
          type="button"
          className="dock-close"
          aria-label="Hide the code panel"
          title="Hide (`)"
          onClick={() => {
            toggleDock();
            // The panel goes away; focus moves to the Code button that brings it back.
            requestAnimationFrame(() =>
              document.querySelector<HTMLButtonElement>('.code-reveal')?.focus(),
            );
          }}
        >
          ×
        </button>
      </div>

      {tab === 'serial' && (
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

      {tab === 'code' && program && (
        <Suspense
          fallback={
            shown ? (
              <CodeView sketch={shown} onOpenCitation={onOpenCitation} />
            ) : (
              <p className="sim-code muted">Opening the editor…</p>
            )
          }
        >
          <ProgramEditor key={program.key} program={program} onOpenCitation={onOpenCitation} />
        </Suspense>
      )}
      {tab === 'code' &&
        !program &&
        (shown ? (
          <CodeView sketch={shown} note={why} onOpenCitation={onOpenCitation} />
        ) : (
          <div className="sim-code">
            <p className="muted">
              No source code is available for {src.kind === 'file' ? src.name : 'this program'}: a
              .hex file only holds the compiled program.
            </p>
            {canEdit && (
              <button
                type="button"
                className="button-secondary"
                onClick={() => sim.setEditing(true)}
              >
                Write a sketch
              </button>
            )}
          </div>
        ))}
      {tab === 'events' && lab.hasEvents && <EventsPanel onOpenCitation={onOpenCitation} />}
      {tab === 'analyser' && <LogicAnalyser />}
    </section>
  );
}

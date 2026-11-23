import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { CircuitProject, TerminalRef } from '../../schemas/circuit';
import { endpointLabel, terminalKey, terminalsOf } from '../../lib/circuit/catalog';
import {
  BODY_SIZE,
  INSERTABLE,
  placementIssues,
  snapToHole,
  terminalPoint,
  worldPose,
} from '../../lib/circuit/geometry';
import { MODEL_SOURCES } from '../../lib/circuit/modelSources';
import { problem, ProjectError, validateProject } from '../../lib/circuit/project';
import type { CircuitSession } from '../../lib/circuit/session';
import type { SceneHandle, WorkspaceMode } from './CircuitScene';

const CircuitScene = lazy(() =>
  import('./CircuitScene').then((m) => ({ default: m.CircuitScene })),
);
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="alert">
        The 3D view could not be loaded. Your project is intact. Use the component and connection
        forms in the tools panel, or reload to retry.
      </p>
    ) : (
      this.props.children
    );
  }
}
type Props = {
  brightness?: Record<string, number>;
  session: CircuitSession;
  project: CircuitProject;
  revision: number;
  selected: string;
  onSelect: (id: string) => void;
  onInspect: (ref: TerminalRef) => void;
  highlighted: Set<string>;
};
type Preview = { project: CircuitProject; revision: number; message: string; error?: string };
export function CircuitWorkspace({
  session,
  project,
  revision,
  selected,
  onSelect,
  onInspect,
  highlighted,
  brightness,
}: Props) {
  const scene = useRef<SceneHandle>(null);
  const [mode, setMode] = useState<WorkspaceMode>('Explore');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [start, setStart] = useState<TerminalRef | null>(null),
    [end, setEnd] = useState<TerminalRef | null>(null);
  const [hover, setHover] = useState<TerminalRef | null>(null);
  const [wireId, setWireId] = useState('');
  const [autoSnap, setAutoSnap] = useState(true);
  const [boardId, setBoardId] = useState('breadboard-1'),
    [anchor, setAnchor] = useState(''),
    [hole, setHole] = useState('A1'),
    [rotation, setRotation] = useState(0);
  const [failure, setFailure] = useState('');
  const c = project.components.find((c) => c.id === selected) ?? project.components[0]!;
  const board =
    project.components.find((c) => c.id === boardId && c.kind === 'breadboard') ??
    project.components.find((c) => c.kind === 'breadboard');
  const anchorId = terminalsOf(c).some((t) => t.id === anchor) ? anchor : terminalsOf(c)[0]!.id;
  const validRef = (ref: TerminalRef | null) =>
    ref &&
    project.components.some(
      (c) => c.id === ref.component && terminalsOf(c).some((t) => t.id === ref.terminal),
    )
      ? ref
      : null;
  const wireStart = validRef(start),
    wireEnd = validRef(end);
  const draft = preview?.revision === revision ? preview : null;
  const shown = draft?.project ?? project;
  const selectedWire = project.wires.find((w) => w.id === wireId);
  const issues = placementIssues(shown);
  const rejectedEdit = session
    .getSnapshot()
    .diagnostics.filter((d) => !d.resolved && d.scope === 'edit')
    .at(-1);
  const marks = new Set(highlighted);
  if (wireStart) marks.add(terminalKey(wireStart));
  if (wireEnd) marks.add(terminalKey(wireEnd));
  if (draft)
    shown.insertions
      .filter((i) => i.lead.component === c.id)
      .forEach((i) => marks.add(terminalKey(i.hole)));
  const cancel = useCallback(() => {
    setPreview(null);
    setStart(null);
    setEnd(null);
  }, []);
  const onFailure = useCallback((message: string) => setFailure(message), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [cancel]);
  const pick = (ref: TerminalRef) => {
    onSelect(ref.component);
    onInspect(ref);
    if (mode !== 'Wire') return;
    if (!wireStart || wireEnd) {
      setStart(ref);
      setEnd(null);
    } else setEnd(ref);
  };
  const previewSnap = () => {
    if (!board) {
      session.report(new Error('Add a breadboard before inserting a component.'));
      return;
    }
    try {
      const next = snapToHole(
        project,
        c.id,
        anchorId,
        { component: board.id, terminal: hole },
        rotation,
      );
      setPreview({
        project: next,
        revision,
        message: `Preview: insert all ${terminalsOf(c).length} leads of ${c.label}. Apply placement to save.`,
      });
    } catch (e) {
      session.report(e);
    }
  };
  const previewMove = (id: string, pose: { x: number; z: number; rotation: number }) => {
    try {
      let next = structuredClone(project);
      const part = next.components.find((c) => c.id === id)!;
      part.pose = { ...pose, parent: null };
      next = validateProject(next);
      if (autoSnap && INSERTABLE.includes(part.kind)) {
        // Proximity is measured in the breadboard's own frame, even after it rotates.
        const nearby = project.components.find((b) => {
          if (b.kind !== 'breadboard') return false;
          const a = (-b.pose.rotation * Math.PI) / 180,
            dx = pose.x - b.pose.x,
            dz = pose.z - b.pose.z;
          return (
            Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < BODY_SIZE.breadboard[0] / 2 &&
            Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) < BODY_SIZE.breadboard[2] / 2
          );
        });
        if (nearby) {
          const lead = terminalsOf(part)[0]!.id,
            point = terminalPoint(next, { component: id, terminal: lead });
          const nearest = terminalsOf(nearby)
            .map((t) => {
              const p = terminalPoint(next, { component: nearby.id, terminal: t.id });
              return { id: t.id, distance: Math.hypot(point[0] - p[0], point[2] - p[2]) };
            })
            .sort((a, b) => a.distance - b.distance)[0]!;
          const relativeRotation = (((pose.rotation - nearby.pose.rotation) % 360) + 360) % 360;
          try {
            next = snapToHole(
              project,
              id,
              lead,
              { component: nearby.id, terminal: nearest.id },
              (Math.round(relativeRotation / 90) * 90) % 360,
            );
          } catch (e) {
            setPreview({
              project: next,
              revision,
              message: 'Insertion preview cannot be applied.',
              error:
                e instanceof ProjectError
                  ? e.issues.map((i) => `${i.message} ${i.hint}`).join(' ')
                  : String(e),
            });
            return;
          }
        }
      }
      setPreview({
        project: next,
        revision,
        message: next.components.find((c) => c.id === id)!.pose.parent
          ? 'Preview: snap all leads into the highlighted holes. Apply placement to save.'
          : 'Preview: move the assembly; existing wires follow its terminals. Apply placement to save.',
      });
    } catch (e) {
      session.report(e);
    }
  };
  const source = MODEL_SOURCES[c.kind];
  return (
    <section className="circuit-section circuit-workspace" aria-labelledby="assembly-title">
      <div className="circuit-workspace-bar">
        <h2 id="assembly-title">3D assembly</h2>
        <div className="circuit-actions" role="group" aria-label="Workspace mode">
          {(['Explore', 'Arrange', 'Wire'] as const).map((name) => (
            <button
              key={name}
              aria-pressed={mode === name}
              onClick={() => {
                cancel();
                setMode(name);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <p className="circuit-mode-help">
        {mode === 'Explore'
          ? 'Select an object or terminal to inspect it.'
          : mode === 'Arrange'
            ? 'Drag a component to preview its placement, then apply. Inserted parts move with their breadboard.'
            : 'Click a start terminal, then an end terminal. Review the preview and connect.'}
      </p>
      <div
        className="circuit-actions circuit-view-controls"
        role="group"
        aria-label="Assembly camera"
      >
        <button aria-label="Zoom in" title="Zoom in" onClick={() => scene.current?.zoom('in')}>
          +
        </button>
        <button aria-label="Zoom out" title="Zoom out" onClick={() => scene.current?.zoom('out')}>
          −
        </button>
        <button onClick={() => scene.current?.fit()}>Fit circuit</button>
        <button onClick={() => scene.current?.focus()}>Focus selected</button>
        <button onClick={() => scene.current?.top()}>Top view</button>
        <button onClick={() => scene.current?.bottom()}>Underside view</button>
      </div>
      <div className="circuit-stage" data-mode={mode} data-preview={!!draft}>
        {failure ? (
          <p role="alert">{failure}</p>
        ) : (
          <SceneBoundary>
            <Suspense fallback={<p>Loading the 3D assembly…</p>}>
              <CircuitScene
                brightness={brightness}
                ref={scene}
                project={shown}
                selected={c.id}
                mode={mode}
                highlighted={marks}
                selectedWire={wireId}
                previewWire={wireStart && wireEnd ? [wireStart, wireEnd] : null}
                onSelect={onSelect}
                onTerminal={pick}
                onHover={setHover}
                onWire={setWireId}
                onMove={previewMove}
                onCancel={cancel}
                onFailure={onFailure}
                onBlockedMove={(id) =>
                  session.report(
                    new ProjectError([
                      problem(
                        'mounted-component',
                        'This component is inserted in a breadboard.',
                        'Move the breadboard, or unplug all leads before moving the component independently.',
                        [id],
                      ),
                    ]),
                  )
                }
              />
            </Suspense>
          </SceneBoundary>
        )}
      </div>
      <p className="circuit-camera-help">
        Drag to orbit. Right-drag to pan. Scroll or pinch to zoom toward the pointer.
      </p>
      <p className="circuit-hover-label">
        {validRef(hover)
          ? endpointLabel(project.components, hover!)
          : `Selected: ${c.label}. Escape cancels a preview.`}
      </p>
      {rejectedEdit && (
        <p className="circuit-placement-issues" role="alert">
          Last rejected edit: {rejectedEdit.message} {rejectedEdit.hint}
        </p>
      )}
      {draft && (
        <div className="circuit-placement-preview" role="status">
          <p>{draft.message}</p>
          {draft.error && <p>{draft.error}</p>}
          <div className="circuit-actions">
            <button
              disabled={!!draft.error}
              onClick={() => {
                if (session.applyPreview(draft.project, draft.revision)) setPreview(null);
              }}
            >
              Apply placement
            </button>
            <button onClick={cancel}>Cancel preview</button>
          </div>
        </div>
      )}
      {preview && !draft && (
        <p role="status">
          The project changed; the old placement preview was cancelled. Preview the placement again.
        </p>
      )}
      {mode === 'Wire' && (
        <div className="circuit-wire-preview" role="status">
          <p>
            {wireStart
              ? `${endpointLabel(project.components, wireStart)} → ${wireEnd ? endpointLabel(project.components, wireEnd) : 'choose an end terminal'}`
              : 'Choose a terminal on the model, or use the named From/To controls under Wires.'}
          </p>
          <div className="circuit-actions">
            <button
              disabled={!wireStart || !wireEnd}
              onClick={() => {
                if (wireStart && wireEnd && session.connect(wireStart, wireEnd)) {
                  setStart(null);
                  setEnd(null);
                }
              }}
            >
              Connect terminals
            </button>
            <button disabled={!wireStart} onClick={cancel}>
              Cancel wire
            </button>
          </div>
        </div>
      )}
      <div className="circuit-row">
        <label>
          Selected object
          <select value={c.id} onChange={(e) => onSelect(e.target.value)}>
            {project.components.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={!!c.pose.parent}
          onClick={() => {
            const pose = worldPose(project, c);
            session.move(c.id, { x: pose.x, z: pose.z, rotation: (pose.rotation + 90) % 360 });
          }}
        >
          Rotate +90°
        </button>
      </div>
      {mode === 'Arrange' && (
        <>
          <label className="circuit-check">
            <input
              type="checkbox"
              checked={autoSnap}
              onChange={(e) => setAutoSnap(e.target.checked)}
            />
            Snap all leads when dragged over a breadboard
          </label>
          <form
            className="circuit-snap-form"
            onSubmit={(e) => {
              e.preventDefault();
              previewSnap();
            }}
          >
            <h3>Insert the selected component</h3>
            <p>
              Preview all lead bindings together. The virtual footprints use formed leads; body
              collisions and wire tension are not modeled.
            </p>
            <div className="circuit-row">
              <label>
                Snap anchor lead
                <select
                  value={anchorId}
                  disabled={!INSERTABLE.includes(c.kind)}
                  onChange={(e) => setAnchor(e.target.value)}
                >
                  {terminalsOf(c).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Snap breadboard
                <select value={board?.id ?? ''} onChange={(e) => setBoardId(e.target.value)}>
                  <option value="" disabled>
                    Add a breadboard
                  </option>
                  {project.components
                    .filter((c) => c.kind === 'breadboard')
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Snap hole
                <select value={hole} onChange={(e) => setHole(e.target.value)}>
                  {board && terminalsOf(board).map((t) => <option key={t.id}>{t.id}</option>)}
                </select>
              </label>
              <label>
                Snap orientation
                <select value={rotation} onChange={(e) => setRotation(Number(e.target.value))}>
                  {[0, 90, 180, 270].map((r) => (
                    <option key={r} value={r}>
                      {r}° relative to breadboard
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button disabled={!board || !INSERTABLE.includes(c.kind)}>Preview insertion</button>
          </form>
        </>
      )}
      {issues.length > 0 && (
        <div className="circuit-placement-issues" role="status">
          <h3>Placement checks</h3>
          <ul>
            {issues.map((issue) => (
              <li key={issue.affected[0]}>
                <strong>{issue.message}</strong>
                <p>{issue.hint}</p>
                <button
                  onClick={() => {
                    onSelect(issue.affected[0]!);
                    setMode('Arrange');
                  }}
                >
                  Select component to correct
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <details className="circuit-model-source">
        <summary>Model provenance: {c.label}</summary>
        <p>{source.description}</p>
        {source.url ? (
          <a
            href={
              source.url.startsWith('https:')
                ? source.url
                : `${import.meta.env.BASE_URL}${source.url}`
            }
            target="_blank"
            rel="noreferrer"
          >
            {source.title}
          </a>
        ) : (
          <p>{source.title}</p>
        )}
        <p>These generated representations are not manufacturer-supplied 3D models.</p>
      </details>
      <details open={!!selectedWire}>
        <summary>Wire routing</summary>
        <label>
          Wire to reshape
          <select value={selectedWire?.id ?? ''} onChange={(e) => setWireId(e.target.value)}>
            <option value="">Choose a wire</option>
            {project.wires.map((w) => (
              <option key={w.id} value={w.id}>
                {endpointLabel(project.components, w.from)} →{' '}
                {endpointLabel(project.components, w.to)}
              </option>
            ))}
          </select>
        </label>
        {selectedWire && (
          <div key={`${selectedWire.id}-${revision}`}>
            <p>
              Bend coordinates are fixed in world space. Only endpoints follow components; crossings
              never connect.
            </p>
            <form
              className="circuit-row"
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                session.edit((p) => {
                  p.wires
                    .find((w) => w.id === selectedWire.id)!
                    .bends.push({ x: Number(data.get('x')), z: Number(data.get('z')) });
                });
              }}
            >
              <label>
                Bend X (mm)
                <input
                  name="x"
                  type="number"
                  required
                  step="any"
                  min={-10000}
                  max={10000}
                  defaultValue={0}
                />
              </label>
              <label>
                Bend Z (mm)
                <input
                  name="z"
                  type="number"
                  required
                  step="any"
                  min={-10000}
                  max={10000}
                  defaultValue={0}
                />
              </label>
              <button>Add bend point</button>
            </form>
            <ol>
              {selectedWire.bends.map((b, i) => (
                <li key={i}>
                  X {b.x}, Z {b.z}{' '}
                  <button
                    onClick={() =>
                      session.edit((p) => {
                        p.wires.find((w) => w.id === selectedWire.id)!.bends.splice(i, 1);
                      })
                    }
                  >
                    Remove bend {i + 1}
                  </button>
                </li>
              ))}
            </ol>
            <form
              className="circuit-row"
              onSubmit={(e) => {
                e.preventDefault();
                const color = String(new FormData(e.currentTarget).get('color'));
                session.edit((p) => {
                  p.wires.find((w) => w.id === selectedWire.id)!.color = color;
                });
              }}
            >
              <label>
                Wire color
                <input name="color" type="color" defaultValue={selectedWire.color} />
              </label>
              <button>Save wire color</button>
              <button type="button" onClick={() => session.disconnect(selectedWire.id)}>
                Disconnect selected wire
              </button>
            </form>
          </div>
        )}
      </details>
    </section>
  );
}

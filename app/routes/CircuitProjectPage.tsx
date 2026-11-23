import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { CircuitComponent, ComponentKind, TerminalRef } from '../schemas/circuit';
import {
  BREADBOARD_GROUPS,
  COMPONENT_KINDS,
  COMPONENT_NAMES,
  endpointLabel,
  terminalKey,
  terminalsOf,
} from '../lib/circuit/catalog';
import {
  compileNets,
  exportProject,
  problem,
  PROGRAMS,
  PROJECT_MAX_BYTES,
  ProjectError,
} from '../lib/circuit/project';
import { CircuitSession, worldPose } from '../lib/circuit/session';
import { CircuitWorkspace } from '../components/circuit/CircuitWorkspace';
import { CircuitSimulation } from '../components/circuit/CircuitSimulation';
import { CircuitClient } from '../lib/circuit/electrical/client';
import { CircuitLessonPanel } from '../components/circuit/CircuitLessonPanel';
import { circuitLessonById, circuitLessons, loadFinished } from '../lib/circuit/lessons';

function Endpoint({
  label,
  components,
  value,
  onChange,
}: {
  label: string;
  components: CircuitComponent[];
  value: TerminalRef;
  onChange: (ref: TerminalRef) => void;
}) {
  const component = components.find((c) => c.id === value.component);
  return (
    <fieldset className="circuit-endpoint">
      <legend>{label}</legend>
      <label>
        {label} component
        <select
          value={component?.id ?? ''}
          onChange={(e) => {
            const c = components.find((c) => c.id === e.target.value)!;
            onChange({ component: c.id, terminal: terminalsOf(c)[0]!.id });
          }}
        >
          <option value="" disabled>
            Choose a component
          </option>
          {components.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        {label} terminal
        <select
          value={component ? value.terminal : ''}
          disabled={!component}
          onChange={(e) => onChange({ ...value, terminal: e.target.value })}
        >
          <option value="" disabled>
            Choose a terminal
          </option>
          {component &&
            terminalsOf(component).map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
        </select>
      </label>
    </fieldset>
  );
}

function ComponentEditor({
  component: c,
  session,
}: {
  component: CircuitComponent;
  session: CircuitSession;
}) {
  const pose = worldPose(session.getSnapshot().project, c);
  return (
    <div className="circuit-component-editor">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          session.edit((p) => {
            const next = p.components.find((x) => x.id === c.id)!;
            next.label = String(data.get('label'));
            if (next.kind === 'resistor' || next.kind === 'potentiometer')
              next.parameters.ohms = Number(data.get('ohms'));
            if (next.kind === 'potentiometer')
              next.parameters.position = Number(data.get('position'));
            if (next.kind === 'led')
              next.parameters.color = String(data.get('color')) as 'red' | 'green' | 'blue';
            if (next.kind === 'uart') next.parameters.baud = Number(data.get('baud')) as 9600;
          });
        }}
      >
        <label>
          Component name
          <input name="label" defaultValue={c.label} required maxLength={80} />
        </label>
        {(c.kind === 'resistor' || c.kind === 'potentiometer') && (
          <label>
            Resistance (Ω)
            <input
              name="ohms"
              type="number"
              min={1}
              max={10000000}
              step="any"
              defaultValue={c.parameters.ohms}
              required
            />
          </label>
        )}
        {c.kind === 'potentiometer' && (
          <label>
            Wiper position (0–1)
            <input
              name="position"
              type="number"
              min={0}
              max={1}
              step="any"
              defaultValue={c.parameters.position}
              required
            />
          </label>
        )}
        {c.kind === 'led' && (
          <label>
            LED color
            <select name="color" defaultValue={c.parameters.color}>
              {['red', 'green', 'blue'].map((color) => (
                <option key={color}>{color}</option>
              ))}
            </select>
          </label>
        )}
        {c.kind === 'uart' && (
          <label>
            Baud rate (8N1)
            <select name="baud" defaultValue={c.parameters.baud}>
              {[9600, 19200, 38400, 57600, 115200].map((baud) => (
                <option key={baud}>{baud}</option>
              ))}
            </select>
          </label>
        )}
        <button type="submit">Save component</button>
      </form>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          session.move(c.id, {
            x: Number(data.get('x')),
            z: Number(data.get('z')),
            rotation: Number(data.get('rotation')),
          });
        }}
      >
        <p>
          Placement updates the 3D assembly.{' '}
          {c.pose.parent &&
            'This part moves with its breadboard; unplug its leads to move it separately.'}
        </p>
        <div className="circuit-row">
          {(['x', 'z', 'rotation'] as const).map((axis) => (
            <label key={axis}>
              {axis === 'rotation' ? 'Rotation (°)' : `${axis.toUpperCase()} (mm)`}
              <input
                name={axis}
                type="number"
                step="any"
                min={axis === 'rotation' ? 0 : -10000}
                max={axis === 'rotation' ? 359.999 : 10000}
                defaultValue={pose[axis]}
                required
                disabled={!!c.pose.parent}
              />
            </label>
          ))}
        </div>
        <button disabled={!!c.pose.parent}>Save placement</button>
      </form>
      <p className="circuit-muted">
        Removing a component also removes its wires and insertions. Removing a breadboard keeps its
        parts at their current positions. Undo restores the edit.
      </p>
      <button disabled={c.kind === 'uno'} onClick={() => session.remove(c.id)}>
        Remove component
      </button>
    </div>
  );
}

export function CircuitProjectPage() {
  const [client] = useState(() => new CircuitClient());
  const [session] = useState(
    () =>
      new CircuitSession(
        {
          getItem: (key) => window.localStorage.getItem(key),
          setItem: (key, value) => window.localStorage.setItem(key, value),
        },
        client.pause,
      ),
  );
  useEffect(() => client.connect(session), [client, session]);
  const simulation = useSyncExternalStore(client.subscribe, client.getSnapshot);
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const { project } = state;
  const [kind, setKind] = useState<ComponentKind>('resistor');
  const [selected, setSelected] = useState('uno-1');
  const [params, setParams] = useSearchParams();
  const lesson = circuitLessonById.get(params.get('lesson') ?? '');
  const lessonStep = Math.min(
    Math.max(1, Number(params.get('step')) || 1),
    lesson?.steps.length ?? 1,
  );
  const [chosenLesson, setChosenLesson] = useState(circuitLessons[0]?.id ?? '');
  const [finished, setFinished] = useState(loadFinished);
  const initial = { component: '', terminal: '' };
  const [from, setFrom] = useState<TerminalRef>(initial),
    [to, setTo] = useState<TerminalRef>(initial);
  const [lead, setLead] = useState<TerminalRef>(initial),
    [hole, setHole] = useState<TerminalRef>(initial);
  const [inspect, setInspect] = useState<TerminalRef>(initial);
  const nets = useMemo(() => compileNets(project), [project]);
  const inspectedNet = nets.find((n) =>
    n.terminals.some((t) => terminalKey(t) === terminalKey(inspect)),
  );
  const inspectedKeys = new Set(inspectedNet?.terminals.map(terminalKey));
  const occupied = new Set(
    [
      ...project.wires.flatMap((w) => [w.from, w.to]),
      ...project.insertions.flatMap((i) => [i.lead, i.hole]),
    ].map(terminalKey),
  );
  const selectedComponent =
    project.components.find((c) => c.id === selected) ?? project.components[0]!;
  const board =
    project.components.find((c) => c.id === inspect.component && c.kind === 'breadboard') ??
    project.components.find((c) => c.kind === 'breadboard');
  const active = state.diagnostics.filter((d) => !d.resolved),
    resolved = state.diagnostics.filter((d) => d.resolved);
  const download = (text: string, name: string) => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const exportFile = () => {
    try {
      download(
        exportProject(project),
        `${project.name.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 70)}.circuit.json`,
      );
    } catch (e) {
      session.report(e);
    }
  };
  const readFile = async (file: File, program: boolean) => {
    const revision = session.getSnapshot().revision;
    try {
      if (file.size > (program ? 150000 : PROJECT_MAX_BYTES))
        throw new Error(
          `The file is too large. Choose ${program ? 'a HEX file under 150 KB' : 'a project under 1 MB'}.`,
        );
      const text = await file.text();
      if (session.getSnapshot().revision !== revision)
        throw new ProjectError([
          problem(
            'changed-during-import',
            'Your project changed while the file was being read.',
            'Choose the file again when you have finished the current edit. Your newer edits have been kept.',
          ),
        ]);
      if (program) session.setProgram({ kind: 'hex', name: file.name, hex: text });
      else session.import(text);
    } catch (e) {
      session.report(e);
    }
  };
  return (
    <div className="page circuit-page">
      <header className="circuit-header">
        <div className="circuit-heading">
          <h1>Circuit projects</h1>
          <Link to="/mcu">Uno explorer ↗</Link>
        </div>
        <p className="visually-hidden">
          Arrange, wire and simulate a 3D Arduino Uno circuit with basic electrical components.
        </p>
        <div className="circuit-project-bar">
          <strong className="circuit-project-name">{project.name}</strong>
          <div className="circuit-actions">
            <button onClick={() => session.undo()} disabled={!state.canUndo}>
              Undo
            </button>
            <button onClick={() => session.redo()} disabled={!state.canRedo}>
              Redo
            </button>
            <button onClick={exportFile}>Export project</button>
          </div>
          <p role="status">
            {
              {
                saved: 'Saved in this browser.',
                unsaved: 'New draft. Autosave starts with your first edit.',
                error: 'Autosave failed. Your draft is still in this tab.',
                blocked: 'Autosave is blocked. The existing saved copy has been preserved.',
              }[state.saveStatus]
            }
          </p>
        </div>
        {state.saveStatus === 'error' && (
          <button onClick={() => session.retrySave()}>Retry save</button>
        )}
        {state.saveStatus === 'blocked' && (
          <div className="circuit-actions">
            <button
              onClick={() => {
                try {
                  const text = session.savedCopy();
                  if (text === null) throw new Error('There is no saved copy to export.');
                  download(text, 'saved-copy-recovery.json');
                } catch (e) {
                  session.report(e);
                }
              }}
            >
              Export existing saved copy
            </button>
            <button onClick={() => session.replaceSavedCopy()}>
              Replace saved copy with this draft
            </button>
          </div>
        )}

        <div className="circuit-help-row">
          {!lesson && (
            <details className="circuit-lessons-menu">
              <summary>Guided lessons</summary>
              <form
                className="circuit-row circuit-lesson-start"
                onSubmit={(e) => {
                  e.preventDefault();
                  setParams({ lesson: chosenLesson, step: '1' });
                }}
              >
                <label>
                  Lesson
                  <select value={chosenLesson} onChange={(e) => setChosenLesson(e.target.value)}>
                    {circuitLessons.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.order}. {l.title}
                        {finished.has(l.id) ? ' (finished)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit">Start lesson (replaces draft; undo available)</button>
              </form>
            </details>
          )}
          <details className="circuit-about">
            <summary>How this simulator works</summary>
            <p>
              The Uno runs the real compiled program, instruction by instruction. Every time a pin
              or part changes, the circuit is solved again with simple teaching models: ideal
              resistors, LEDs and diodes as a fixed voltage drop plus a small resistance, a
              grounded-emitter NPN switch, and a virtual 5 V logic-level UART terminal. Voltages are
              measured against the circuit's GND.
            </p>
            <p>
              There is no capacitance, inductance, heating, damage or analog amplification, and the
              Uno's USB, regulator and power selection are not simulated. When the model cannot give
              a single answer (a floating input, an undriven base) it shows Unknown and explains why
              instead of guessing. “No active findings” means no problem was detected within these
              models, not that real hardware will behave identically.
            </p>
            <p>
              Each model and its sources (datasheet pages) are listed under Electrical models,
              limits and sources below. Every known difference from real boards is recorded in the
              project's documentation, docs/simulation-differences.md.
            </p>
          </details>
        </div>
      </header>
      {lesson && (
        <CircuitLessonPanel
          key={lesson.id}
          lesson={lesson}
          index={lessonStep - 1}
          project={project}
          snapshot={simulation.snapshot}
          session={session}
          onStep={(i) => setParams({ lesson: lesson.id, step: String(i + 1) })}
          onExit={() => {
            setFinished(loadFinished());
            setParams({});
          }}
          onSelect={setSelected}
        />
      )}
      <div className="circuit-desk">
        <div className="circuit-main">
          <CircuitSimulation
            client={client}
            session={session}
            project={project}
            {...simulation}
            inspect={inspect}
            onInspect={setInspect}
            onSelect={setSelected}
          >
            <CircuitWorkspace
              key={project.id}
              session={session}
              project={project}
              revision={state.revision}
              selected={selectedComponent.id}
              onSelect={setSelected}
              onInspect={setInspect}
              highlighted={inspectedKeys}
              brightness={simulation.snapshot?.brightness}
            />
          </CircuitSimulation>
        </div>
        <aside className="circuit-tools" aria-label="Circuit tools">
          <div className="circuit-tools-heading">
            <h2>Tools</h2>
            <span>Components, wiring and files</span>
          </div>
          <details className="circuit-tool" open>
            <summary>
              <h2 id="components-title">Components ({project.components.length})</h2>
            </summary>
            <section className="circuit-section" aria-labelledby="components-title">
              <form
                className="circuit-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (session.add(kind))
                    setSelected(session.getSnapshot().project.components.at(-1)!.id);
                }}
              >
                <label>
                  Component type
                  <select value={kind} onChange={(e) => setKind(e.target.value as ComponentKind)}>
                    {COMPONENT_KINDS.filter((k) => k !== 'uno').map((k) => (
                      <option key={k} value={k}>
                        {COMPONENT_NAMES[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <button>Add component</button>
              </form>
              <label>
                Edit component
                <select value={selectedComponent.id} onChange={(e) => setSelected(e.target.value)}>
                  {project.components.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <ComponentEditor
                key={`${selectedComponent.id}-${state.revision}`}
                component={selectedComponent}
                session={session}
              />
            </section>
          </details>
          <details className="circuit-tool">
            <summary>
              <h2 id="wires-title">Wires ({project.wires.length})</h2>
            </summary>
            <section className="circuit-section" aria-labelledby="wires-title">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  session.connect(from, to);
                }}
              >
                <Endpoint
                  label="From"
                  components={project.components}
                  value={from}
                  onChange={setFrom}
                />
                <Endpoint label="To" components={project.components} value={to} onChange={setTo} />
                <p className="circuit-muted">
                  Preview:{' '}
                  {from.component ? endpointLabel(project.components, from) : 'Choose a start'} →{' '}
                  {to.component ? endpointLabel(project.components, to) : 'choose an end'}
                </p>
                <button>Add wire</button>
              </form>
              <ul className="circuit-connections">
                {project.wires.map((w) => (
                  <li key={w.id}>
                    <span>
                      {endpointLabel(project.components, w.from)} →{' '}
                      {endpointLabel(project.components, w.to)}
                    </span>
                    <button
                      aria-label={`Disconnect ${endpointLabel(project.components, w.from)} to ${endpointLabel(project.components, w.to)}`}
                      onClick={() => session.disconnect(w.id)}
                    >
                      Disconnect
                    </button>
                  </li>
                ))}
              </ul>
              <p>
                Each physical terminal accepts one wire or inserted lead. Use another connected
                breadboard hole or an explicit junction for branches. Wire crossings do not connect.
              </p>
              <p className="circuit-muted">
                Uno terminal names and fixed connections use the existing CAD-derived board data.{' '}
                <a
                  href={`${import.meta.env.BASE_URL}datasheets/arduino-uno-rev3-schematic.pdf#page=1`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Arduino UNO Rev3 schematic, p. 1
                </a>
                .
              </p>
            </section>
          </details>
          <details className="circuit-tool">
            <summary>
              <h2 id="insertions-title">Breadboard insertions ({project.insertions.length})</h2>
            </summary>
            <section className="circuit-section" aria-labelledby="insertions-title">
              <p>
                Bind individual leads to holes. For a fitted 3D placement, use Arrange → Preview
                insertion in the assembly. Individual bindings are preserved, with placement
                warnings if leads do not align.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (session.insert(lead, hole)) setInspect(hole);
                }}
              >
                <Endpoint
                  label="Lead"
                  components={project.components.filter(
                    (c) => !['uno', 'breadboard', 'uart', 'junction'].includes(c.kind),
                  )}
                  value={lead}
                  onChange={setLead}
                />
                <Endpoint
                  label="Hole"
                  components={project.components.filter((c) => c.kind === 'breadboard')}
                  value={hole}
                  onChange={setHole}
                />
                <button>Insert lead</button>
              </form>
              <ul className="circuit-connections">
                {project.insertions.map((i) => (
                  <li key={i.id}>
                    <span>
                      {endpointLabel(project.components, i.lead)} →{' '}
                      {endpointLabel(project.components, i.hole)}
                    </span>
                    <button
                      onClick={() => session.unplug(i.id)}
                      aria-label={`Unplug ${endpointLabel(project.components, i.lead)}`}
                    >
                      Unplug
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </details>
          <details className="circuit-tool">
            <summary>
              <h2 id="nets-title">Inspect connections</h2>
            </summary>
            <section className="circuit-section" aria-labelledby="nets-title">
              <Endpoint
                label="Inspect"
                components={project.components}
                value={inspect}
                onChange={setInspect}
              />
              <p>
                {nets.filter((n) => n.externallyConnected).length} connection groups include your
                wires or inserted leads.
              </p>
              {inspectedNet && (
                <div aria-live="polite">
                  <h3>Connected terminals ({inspectedNet.terminals.length})</h3>
                  <ul className="circuit-net-members">
                    {inspectedNet.terminals.map((t) => (
                      <li key={terminalKey(t)}>
                        {endpointLabel(project.components, t)}
                        {occupied.has(terminalKey(t)) ? ' — occupied' : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {board && (
                <>
                  <h3>{board.label}: contact map</h3>
                  <p>
                    Virtual breadboard v1: A–E and F–J are separate five-hole groups on each of 30
                    rows. Each of the four 25-hole rails is continuous; rails are separate from rows
                    and each other. This is a software-defined layout, not a manufacturer model.
                  </p>
                  <p>
                    Select a hole with the Inspect controls to highlight its complete connection
                    group. Filled holes are occupied; outlined holes are connected to the selection.
                  </p>
                  <div className="circuit-breadboard" aria-hidden="true">
                    {BREADBOARD_GROUPS.map((group) => (
                      <div
                        className={`circuit-contact-group ${group[0]!.includes('.') ? 'rail' : ''}`}
                        key={group[0]}
                      >
                        {group.map((terminal) => {
                          const key = terminalKey({ component: board.id, terminal });
                          return (
                            <span
                              key={terminal}
                              className={`${occupied.has(key) ? 'occupied' : ''} ${inspectedKeys.has(key) ? 'connected' : ''}`}
                              title={terminal}
                            >
                              {terminal}
                            </span>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </details>
          <details className="circuit-tool">
            <summary>
              <h2 id="program-title">Saved program</h2>
            </summary>
            <section className="circuit-section" aria-labelledby="program-title">
              <p>
                The project keeps a verified bundled-program reference or an uploaded HEX image. Run
                it with the electrical simulation controls beside the assembly. Serial programs use
                a wired UART terminal.
              </p>
              <label>
                Bundled program
                <select
                  value={project.program.kind === 'bundled' ? project.program.id : ''}
                  onChange={(e) => {
                    const program = PROGRAMS.find((p) => p.id === e.target.value);
                    session.setProgram(
                      program ? { kind: 'bundled', ...program } : { kind: 'none' },
                    );
                  }}
                >
                  <option value="">No bundled program</option>
                  {PROGRAMS.map((p) => (
                    <option key={p.id}>{p.id}</option>
                  ))}
                </select>
              </label>
              <label>
                Upload HEX program
                <input
                  type="file"
                  accept=".hex"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void readFile(file, true);
                  }}
                />
              </label>
              {project.program.kind === 'hex' && (
                <p>
                  Included image: {project.program.name}.{' '}
                  <button onClick={() => session.setProgram({ kind: 'none' })}>
                    Remove uploaded program
                  </button>
                </p>
              )}
              <details>
                <summary>Project revisions</summary>
                <p>
                  Electrical: {state.electricalRevision}. Layout: {state.layoutRevision}. Placement
                  edits preserve connection identities. Connection and component-value edits pause
                  simulation; potentiometer position changes operate live.
                </p>
              </details>
            </section>
          </details>
          <details className="circuit-tool">
            <summary>
              <h2 id="project-title">Your project</h2>
            </summary>
            <section className="circuit-section" aria-labelledby="project-title">
              <p>Projects reopen stopped. Undo keeps the last 50 edits in this tab.</p>
              <form
                className="circuit-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = String(new FormData(e.currentTarget).get('name'));
                  session.edit((p) => {
                    p.name = name;
                  });
                }}
              >
                <label>
                  Project name
                  <input
                    key={project.name}
                    name="name"
                    defaultValue={project.name}
                    maxLength={100}
                    required
                  />
                </label>
                <button>Rename project</button>
              </form>
              <div className="circuit-actions">
                <button onClick={() => session.new()}>New project</button>
              </div>
              <label>
                Import project
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void readFile(file, false);
                  }}
                />
              </label>
            </section>
          </details>
        </aside>
      </div>
      <section className="circuit-section circuit-diagnostics" aria-labelledby="diagnostics-title">
        <h2 id="diagnostics-title">Diagnostics</h2>
        <div aria-live="polite" aria-atomic="true">
          {active.length ? (
            <ul>
              {active.map((d, i) => (
                <li key={`${d.code}-${i}`}>
                  <strong>{d.message}</strong>
                  <p>{d.hint}</p>
                  {d.affected
                    .filter((id) => project.components.some((c) => c.id === id))
                    .map((id) => (
                      <button key={id} onClick={() => setSelected(id)}>
                        Select {project.components.find((c) => c.id === id)!.label}
                      </button>
                    ))}
                </li>
              ))}
            </ul>
          ) : (
            <p>No project-edit or storage errors.</p>
          )}
        </div>
        <details>
          <summary>Resolved messages ({resolved.length})</summary>
          <ul>
            {resolved.map((d, i) => (
              <li key={i}>
                {d.message} <span className="circuit-muted">{d.hint}</span>
              </li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  );
}

import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { EditorView } from '@codemirror/view';
import { CardBody, CodeText } from '../components/mcu/CardBody';
import { LogicStrip, type LogicTab } from '../components/logic/LogicStrip';
import { LogicWaves } from '../components/logic/LogicWaves';
import { VerilogEditor } from '../components/logic/VerilogEditor';
import { revealLine } from '../components/logic/editorCommands';
import { Segmented } from '../components/Segmented';
import type { LogicRun } from '../lib/logic/circuit';
import { LogicBuilds } from '../lib/logic/builds';
import {
  loadEdit,
  MINE_ID,
  originalOf,
  saveEdit,
  starterById,
  starters,
} from '../lib/logic/content';
import { YosysClient } from '../lib/logic/yosysClient';
import type { Citation } from '../schemas';

// DigitalJS (with its layout engine) loads with the first circuit; PDF.js with the first source.
const CircuitView = lazy(() => import('../components/logic/CircuitView'));
const DatasheetViewer = lazy(() => import('../components/datasheet/DatasheetViewer'));

/** One synthesiser (and its builds) for the whole visit, so coming back does not load it again. */
let lab: { yosys: YosysClient; builds: LogicBuilds } | null = null;
const getLab = () => {
  if (!lab) {
    const yosys = new YosysClient();
    lab = { yosys, builds: new LogicBuilds(yosys) };
  }
  return lab;
};

const SPEEDS = [
  { value: '1', label: '1 Hz' },
  { value: '2', label: '2 Hz' },
  { value: '5', label: '5 Hz' },
  { value: '10', label: '10 Hz' },
];

const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(ms < 1000 ? 2 : 1)} s`;

export function LogicLabPage() {
  const [params] = useSearchParams();
  const asked = params.get('module') ?? '';
  const id = asked === MINE_ID || starterById.has(asked) ? asked : (starters[0]?.id ?? MINE_ID);
  const starter = starterById.get(id);
  const title = starter?.title ?? 'My module';

  const { yosys, builds } = getLab();
  const yosysState = useSyncExternalStore(yosys.subscribe, yosys.getState);
  useSyncExternalStore(builds.subscribe, builds.snapshot);
  const build = builds.get(id);

  // The text of each module opened in this visit; edits are also saved in the browser.
  const [texts, setTexts] = useState<Record<string, string>>({});
  const source = texts[id] ?? loadEdit(id) ?? originalOf(id);
  const edited = source !== originalOf(id);
  const setSource = (v: string) => {
    setTexts((t) => ({ ...t, [id]: v }));
    saveEdit(id, v);
  };

  // The strip's tab, per module; a failed build opens its messages.
  const [tabs, setTabs] = useState<Record<string, LogicTab>>({});
  const tab = tabs[id] ?? 'io';
  const setTab = (t: LogicTab) => setTabs((all) => ({ ...all, [id]: t }));
  useEffect(
    () => builds.whenFailed((failed) => setTabs((all) => ({ ...all, [failed]: 'messages' }))),
    [builds],
  );

  const [citation, setCitation] = useState<Citation | null>(null);
  const editor = useRef<EditorView | null>(null);
  const latest = useRef(source);
  useEffect(() => {
    latest.current = source;
  });

  // Opening a module builds it, so its circuit is there to try straight away.
  const ready = yosysState.kind === 'ready';
  useEffect(() => {
    if (ready) void builds.build(id, latest.current, false);
  }, [id, ready, builds]);
  const rebuild = () => {
    if (ready) void builds.build(id, latest.current);
  };

  // The running circuit, made by the circuit view once DigitalJS has drawn it.
  const [run, setRun] = useState<LogicRun | null>(null);
  const [, setVersion] = useState(0);
  useEffect(() => run?.subscribe(() => setVersion((v) => v + 1)), [run]);

  // The clock: stopped until the learner starts it, and stopped again for every new circuit.
  const [clock, setClock] = useState<{ run: LogicRun | null; on: boolean }>({
    run: null,
    on: false,
  });
  const clockOn = clock.run === run && clock.on;
  const [hz, setHz] = useState('1');
  const clocked = !!run?.clock;
  useEffect(() => {
    if (!run || !clocked || !clockOn) return;
    const t = setInterval(() => run.tick(), 1000 / Number(hz));
    return () => clearInterval(t);
  }, [run, clocked, clockOn, hz]);

  const circuit = build.kind === 'done' ? build.circuit : undefined;
  const diagnostics = build.kind === 'done' && build.source === source ? build.diagnostics : [];
  const changedSinceBuild = build.kind === 'done' && build.source !== source;
  const problems = diagnostics.filter((d) => d.severity !== 'note');

  const status =
    yosysState.kind === 'loading'
      ? `Preparing the synthesiser${yosysState.total ? `: ${Math.round((100 * yosysState.done) / yosysState.total)} %` : '…'}. It loads once, then the browser keeps it.`
      : yosysState.kind === 'failed'
        ? `The synthesiser could not load: ${yosysState.message}`
        : build.kind === 'done'
          ? build.circuit
            ? `Built in ${formatSeconds(build.ms)}${problems.length ? `, ${problems.length} ${problems.length === 1 ? 'message' : 'messages'}` : ''}.${changedSinceBuild ? ' Changed since: build again to update the circuit.' : ''}`
            : `The build failed${changedSinceBuild ? ' (the code has changed since)' : ''}: see Messages.`
          : 'Building…';

  return (
    <div className="logic-lab">
      <h1 className="visually-hidden">Logic lab: {title}</h1>
      <aside className="logic-side" aria-label="Modules">
        <nav aria-labelledby="logic-modules-title">
          <h2 id="logic-modules-title">Modules</h2>
          <ul className="logic-module-list">
            {starters.map((s) => (
              <li key={s.id}>
                <Link to={`/logic?module=${s.id}`} aria-current={s.id === id ? 'page' : undefined}>
                  {s.title}
                </Link>
              </li>
            ))}
            <li>
              <Link
                to={`/logic?module=${MINE_ID}`}
                aria-current={id === MINE_ID ? 'page' : undefined}
              >
                My module
              </Link>
            </li>
          </ul>
        </nav>
        <section className="logic-card" aria-labelledby="logic-card-title">
          <h2 id="logic-card-title">{title}</h2>
          {starter ? (
            <>
              <p className="part-summary">{starter.summary}</p>
              <CardBody
                body={starter.body}
                citations={starter.citations}
                onOpenCitation={setCitation}
              />
              <h3>Try this</h3>
              <p>
                <CodeText text={starter.tryThis} />
              </p>
              {starter.related.blocks.map((b) => (
                <p key={b.id}>
                  <Link className="inline-link" to={`/mcu/chip/${b.chip}?block=${b.id}`}>
                    {b.name} in the chip explorer
                  </Link>
                </p>
              ))}
            </>
          ) : (
            <p>
              Write any module here. Its inputs become switches and number boxes, its outputs lamps
              and numbers; an input called <code className="mono">clk</code> is driven by the clock.
              It is saved in this browser.
            </p>
          )}
        </section>
      </aside>

      <section className="logic-code" aria-labelledby="logic-code-title">
        <div className="logic-code-bar">
          <h2 id="logic-code-title">
            Verilog <span className="muted mono">{starter?.file ?? 'mine.v'}</span>
          </h2>
          <div className="logic-code-actions run-buttons">
            {edited && (
              <button
                type="button"
                onClick={() => {
                  setSource(originalOf(id));
                }}
              >
                {id === MINE_ID ? 'Start again' : 'Reset to original'}
              </button>
            )}
            <button
              type="button"
              className="run-primary"
              disabled={!ready || build.kind === 'building'}
              onClick={rebuild}
              aria-keyshortcuts="Control+Enter Meta+Enter"
            >
              Build
            </button>
          </div>
        </div>
        <p className="logic-status muted" role="status">
          {status}
        </p>
        <VerilogEditor
          docKey={id}
          value={source}
          onChange={setSource}
          onBuild={rebuild}
          diagnostics={diagnostics}
          label={`Verilog source of ${title}. Control or Command and Enter builds it.`}
          viewRef={editor}
        />
      </section>

      <section className="logic-stage" aria-labelledby="logic-stage-title">
        <div className="logic-stage-bar">
          <h2 id="logic-stage-title">Circuit</h2>
          {clocked && (
            <div className="logic-clock" role="group" aria-label="Clock">
              <span className="muted">Clock</span>
              <span className="run-buttons">
                <button
                  type="button"

                  onClick={() => run?.tick()}
                  disabled={clockOn}
                >
                  Step
                </button>
                <button
                  type="button"

                  aria-pressed={clockOn}
                  onClick={() => setClock({ run, on: !clockOn })}
                >
                  {clockOn ? 'Pause' : 'Run'}
                </button>
              </span>
              <Segmented label="Clock speed" options={SPEEDS} value={hz} onChange={setHz} />
            </div>
          )}
        </div>
        <div className="logic-circuit">
          {circuit ? (
            <Suspense
              fallback={<p className="muted logic-circuit-empty">Loading the circuit view…</p>}
            >
              <CircuitView
                circuit={circuit.json}
                ports={circuit.ports}
                title={title}
                onRun={setRun}
              />
            </Suspense>
          ) : (
            <p className="muted logic-circuit-empty">
              {yosysState.kind === 'loading'
                ? 'The circuit appears here once the synthesiser is ready.'
                : build.kind === 'done'
                  ? 'No circuit: the last build failed. Its messages say why.'
                  : 'Building…'}
            </p>
          )}
        </div>
        <LogicStrip
          tab={tab}
          onTab={setTab}
          ports={run?.ports ?? []}
          values={run?.values() ?? {}}
          onSet={(net, v) => run?.set(net, v)}
          waves={<LogicWaves ports={run?.ports ?? []} samples={run?.samples ?? []} />}
          diagnostics={diagnostics}
          onGoToLine={(line) => editor.current && revealLine(editor.current, line)}
          onOpenCitation={setCitation}
        />
      </section>

      {citation && (
        <Suspense fallback={null}>
          <DatasheetViewer citation={citation} onClose={() => setCitation(null)} />
        </Suspense>
      )}
    </div>
  );
}

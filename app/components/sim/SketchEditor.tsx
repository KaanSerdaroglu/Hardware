import { cpp } from '@codemirror/legacy-modes/mode/clike';
import type { EditorView } from '@codemirror/view';
import { useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router';
import { compiler } from '../../lib/compile/client';
import { EMPTY_SKETCH, loadMySketch, saveMySketch } from '../../lib/compile/mySketch';
import type { CompileResult, Diagnostic } from '../../lib/compile/toolchain';
import { demoStart, sketchById, sketches } from '../../lib/sketches';
import { CodeEditor } from '../CodeEditor';
import { revealLine } from '../editorCommands';
import { useSim, useSimStatus } from './simContext';

type Failure = Extract<CompileResult, { ok: false }>;

const mb = (bytes: number) => (bytes / 1e6).toFixed(1);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** What went wrong, in a sentence, before GCC's own words. */
function failureSummary(f: Failure) {
  const errors = f.diagnostics.filter((d) => d.severity === 'error').length;
  if (f.stage === 'size') return 'The program does not fit in the Uno’s flash memory.';
  if (f.stage === 'ld')
    return errors
      ? `The sketch compiled, but linking it failed: ${plural(errors, 'problem')} in your code.`
      : 'The sketch compiled, but linking it failed.';
  return errors ? `The compiler found ${plural(errors, 'error')}.` : 'The compiler stopped.';
}

/**
 * The learner's own sketch: an editor in the Code tab, compiled in the browser with the same
 * avr-gcc and flags as the demos, then loaded onto the simulated board.
 */
export function SketchEditor() {
  const sim = useSim();
  const status = useSimStatus();
  const [, setParams] = useSearchParams();
  const client = compiler();
  const cstatus = useSyncExternalStore(client.subscribe, client.getStatus);
  const saved = loadMySketch();
  const [source, setSource] = useState(saved?.source ?? EMPTY_SKETCH);
  const [failure, setFailure] = useState<Failure | null>(null);
  const view = useRef<EditorView | null>(null);
  const basedOn = saved?.basedOn ?? null;
  const busy = cstatus.phase === 'loading' || cstatus.phase === 'compiling';

  const change = (text: string) => {
    setSource(text);
    saveMySketch({ source: text, basedOn });
  };

  const compile = async () => {
    if (busy) return;
    setFailure(null);
    let result: CompileResult;
    try {
      result = await client.compile(source);
    } catch {
      return; // the client's status says why
    }
    if (!result.ok) {
      setFailure(result);
      return;
    }
    const demo = basedOn ? sketchById.get(basedOn) : undefined;
    sim.loadCompiled(source, result.hex, result.lines, basedOn, demo ? demoStart(demo).analog : []);
  };

  const back = () => {
    const demo = sketchById.get(basedOn ?? '') ?? sketches.find((s) => s.hexUrl);
    const current = status.source;
    if (!demo?.hexUrl || (current?.kind === 'demo' && current.id === demo.id)) {
      sim.setEditing(false);
      return;
    }
    const { watched, analog } = demoStart(demo);
    void sim.loadDemo(demo.id, demo.hexUrl, watched, analog, demo.lines);
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('sketch', demo.id);
      return next;
    });
  };

  const marks: Diagnostic[] = failure?.diagnostics ?? [];
  const errors = marks.filter((d) => d.severity !== 'note');
  const statusText = cstatus.error
    ? `The compiler could not load: ${cstatus.error}`
    : cstatus.phase === 'loading'
      ? cstatus.total
        ? `Loading the compiler… ${mb(cstatus.loaded)} of ${mb(cstatus.total)} MB`
        : 'Loading the compiler…'
      : cstatus.phase === 'compiling'
        ? 'Compiling…'
        : failure
          ? failureSummary(failure)
          : '';

  return (
    <div className="sim-code sim-editor">
      <div className="code-bar">
        <span className="run-buttons">
          <button
            type="button"
            className="run-primary"
            disabled={busy}
            onClick={() => void compile()}
            aria-keyshortcuts="Control+Enter Meta+Enter"
          >
            Compile and run
          </button>
          <button type="button" onClick={back}>
            Back to the demo
          </button>
        </span>
        <span
          className={`sim-editor-status${failure || cstatus.error ? ' fail' : ''}`}
          role="status"
        >
          {statusText}
        </span>
      </div>
      {cstatus.phase === 'loading' && cstatus.total > 0 && (
        <progress
          className="sim-editor-progress"
          max={cstatus.total}
          value={cstatus.loaded}
          aria-label="Compiler download"
        />
      )}

      <CodeEditor
        docKey="my-sketch"
        language={cpp}
        value={source}
        onChange={change}
        onBuild={() => void compile()}
        diagnostics={marks}
        label="Your sketch, in Arduino C++. Control or Command and Enter compiles and runs it."
        viewRef={view}
      />

      {failure && (
        <div className="sim-compile-messages">
          {errors.length > 0 && (
            <ol className="logic-messages">
              {errors.map((d, i) => (
                <li key={i} className={`logic-message logic-message-${d.severity}`}>
                  <h3>
                    <span className="logic-message-kind">
                      {d.severity === 'error' ? 'Error' : 'Warning'}
                    </span>{' '}
                    <button
                      type="button"
                      className="inline-link"
                      onClick={() => view.current && revealLine(view.current, d.line)}
                    >
                      line {d.line}
                    </button>
                    : <span className="mono">{d.text}</span>
                  </h3>
                </li>
              ))}
            </ol>
          )}
          <details open={errors.length === 0}>
            <summary>What the compiler said</summary>
            <pre className="logic-yosys mono">{failure.log.trim()}</pre>
          </details>
        </div>
      )}

      <p className="muted sim-editor-note">
        Kept in this browser as My sketch. It is compiled here, with the same avr-gcc 7.3.0 and
        flags as the demos (<span className="mono">-Og</span>, so you can step it line by line). It
        can include SPI, Wire, EEPROM and SoftwareSerial.
      </p>
    </div>
  );
}

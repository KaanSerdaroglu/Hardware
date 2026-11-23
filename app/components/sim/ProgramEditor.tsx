import { cpp } from '@codemirror/legacy-modes/mode/clike';
import type { EditorView } from '@codemirror/view';
import { useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router';
import { compiler } from '../../lib/compile/client';
import {
  clearDraft,
  draftsVersion,
  getDraft,
  setDraft,
  subscribeDrafts,
} from '../../lib/compile/drafts';
import { loadMySketch, saveMySketch } from '../../lib/compile/mySketch';
import type { CompileResult, Diagnostic } from '../../lib/compile/toolchain';
import { demoStart, sketchById, sketches } from '../../lib/sketches';
import type { AnyCitation, Citation } from '../../schemas';
import { CodeEditor } from '../CodeEditor';
import { revealLine } from '../editorCommands';
import { Sources } from '../mcu/CardBody';
import { LineDid } from './CodeView';
import { useSim, useSimStatus } from './simContext';

type Failure = Extract<CompileResult, { ok: false }>;

/** The program in the editor. */
export interface EditedProgram {
  /** Its draft's key: "demo:<id>" or "mine". */
  key: string;
  title: string;
  /** The saved text: the demo's source, or My sketch as last saved. */
  saved: string;
  /** True when this program is the one on the chip now. */
  running: boolean;
  /** Line table of the running build: [byte address, line]. */
  lines: [number, number][];
  /** The demo whose parts stay wired to the board. */
  basedOn: string | null;
  hex?: string;
  summary?: string;
  citations?: AnyCitation[];
}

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
 * The Code tab on the Uno: the program is always editable, and edits run only once saved. Save
 * and run compiles in the browser (the same avr-gcc and flags as the demos), keeps the text as
 * My sketch and loads it; until then the old program keeps running. While the text matches the
 * running program, the editor shows the line the chip reached, breakpoints and Step line.
 */
export function ProgramEditor({
  program,
  onOpenCitation,
}: {
  program: EditedProgram;
  onOpenCitation: (c: Citation) => void;
}) {
  const sim = useSim();
  const status = useSimStatus();
  const [, setParams] = useSearchParams();
  const client = compiler();
  const cstatus = useSyncExternalStore(client.subscribe, client.getStatus);
  useSyncExternalStore(subscribeDrafts, draftsVersion);
  const draft = getDraft(program.key);
  const text = draft ?? program.saved;
  const dirty = draft !== undefined;
  // The line features only make sense while the text is the running program.
  const live = program.running && !dirty;
  const [failure, setFailure] = useState<Failure | null>(null);
  const [confirming, setConfirming] = useState(false);
  const view = useRef<EditorView | null>(null);
  const busy = cstatus.phase === 'loading' || cstatus.phase === 'compiling';

  const save = async (replace = false) => {
    if (busy) return;
    // Saving a demo's text makes it My sketch: ask first if that replaces a different one.
    const mine = loadMySketch();
    if (!replace && program.key !== 'mine' && mine?.source.trim() && mine.source !== text) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setFailure(null);
    let result: CompileResult;
    try {
      result = await client.compile(text);
    } catch {
      return; // the client's status says why
    }
    if (!result.ok) {
      setFailure(result);
      return;
    }
    saveMySketch({ source: text, basedOn: program.basedOn });
    clearDraft(program.key);
    clearDraft('mine');
    const demo = program.basedOn ? sketchById.get(program.basedOn) : undefined;
    sim.loadCompiled(
      text,
      result.hex,
      result.lines,
      program.basedOn,
      demo ? demoStart(demo).analog : [],
    );
  };

  const back = () => {
    const demo = sketchById.get(program.basedOn ?? '') ?? sketches.find((s) => s.hexUrl);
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
          ? `${failureSummary(failure)} The board keeps running the last saved program.`
          : dirty
            ? program.running
              ? 'Unsaved changes. Save to run them; the line markers come back after.'
              : 'Unsaved changes.'
            : !program.running
              ? 'Not running yet. Save and run compiles it and loads it onto the board.'
              : '';

  return (
    <div className="sim-code sim-editor">
      <div className="code-bar">
        <span className="run-buttons">
          <button
            type="button"
            className="run-primary"
            disabled={busy || (program.running && !dirty && program.key === 'mine')}
            onClick={() => void save()}
            aria-keyshortcuts="Control+S Meta+S Control+Enter Meta+Enter"
            title="Save and run (Ctrl or ⌘ and S)"
          >
            Save and run
          </button>
          <button type="button" disabled={!live || !status.hasLines} onClick={sim.stepLine}>
            Step line
          </button>
        </span>
        {dirty && (
          <button type="button" className="inline-link" onClick={() => clearDraft(program.key)}>
            Discard changes
          </button>
        )}
        {program.key === 'mine' && (
          <button type="button" className="inline-link" onClick={back}>
            Back to the demo
          </button>
        )}
        {program.hex && live && (
          <a
            className="inline-link"
            href={`data:text/plain;charset=utf-8,${encodeURIComponent(program.hex)}`}
            download="sketch.hex"
          >
            Download .hex
          </a>
        )}
        <span
          className={`sim-editor-status${failure || cstatus.error ? ' fail' : dirty ? ' dirty' : ''}`}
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
      {confirming && (
        <div className="sim-replace" role="alertdialog" aria-labelledby="sim-replace-text">
          <p id="sim-replace-text">
            Saving keeps this as My sketch, in place of the different sketch kept in this browser.
          </p>
          <span className="run-buttons">
            <button type="button" className="run-primary" onClick={() => void save(true)}>
              Replace My sketch and run
            </button>
            <button type="button" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </span>
        </div>
      )}

      {live && <LineDid />}

      <CodeEditor
        docKey={program.key}
        language={cpp}
        value={text}
        onChange={(t) => setDraft(program.key, t, program.saved)}
        onBuild={() => void save()}
        onSave={() => void save()}
        diagnostics={marks}
        label={`Code of ${program.title}, in Arduino C++. Control or Command and S saves and runs it; F9 sets or clears a breakpoint on the current line.`}
        viewRef={view}
        lines={{
          current: live ? status.line : null,
          breakpoints: live ? status.breakpoints : [],
          stoppable: live ? [...new Set(program.lines.map(([, line]) => line))] : [],
        }}
        onToggleBreakpoint={sim.toggleBreakpoint}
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
        Edits are kept for this visit until you save. Saving compiles the sketch here, with the same
        avr-gcc 7.3.0 and flags as the demos (<span className="mono">-Og</span>, so you can step it
        line by line), keeps it in this browser as My sketch and runs it. Click a line number, or
        press F9, to stop on a line. It can include SPI, Wire, EEPROM and SoftwareSerial.
      </p>
      {program.summary && <p className="sim-code-summary">{program.summary}</p>}
      {program.citations && (
        <Sources citations={program.citations} onOpenCitation={onOpenCitation} />
      )}
    </div>
  );
}

import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import {
  HighlightStyle,
  StreamLanguage,
  syntaxHighlighting,
  bracketMatching,
  type StreamParser,
} from '@codemirror/language';
import { EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  GutterMarker,
  gutterLineClass,
  keymap,
  lineNumbers,
  highlightActiveLine,
  type DecorationSet,
} from '@codemirror/view';
import { RangeSet } from '@codemirror/state';
import { tags } from '@lezer/highlight';
import { useEffect, useRef } from 'react';

/** A message to mark on its line; notes and messages without a line are not marked. */
export interface LineMark {
  line?: number | null;
  severity: 'error' | 'warning' | 'note';
}

/** Colours come from the app's tokens, so light and dark follow the rest of the page. */
const highlight = HighlightStyle.define([
  { tag: tags.keyword, color: 'var(--code-keyword)' },
  { tag: [tags.number, tags.bool], color: 'var(--code-number)' },
  { tag: tags.comment, color: 'var(--ink-muted)', fontStyle: 'italic' },
  { tag: tags.string, color: 'var(--code-string)' },
  { tag: [tags.meta, tags.typeName], color: 'var(--code-keyword)' },
]);

const theme = EditorView.theme({
  '&': { color: 'var(--ink)', backgroundColor: 'var(--panel)', height: '100%' },
  '.cm-content': { fontFamily: 'var(--mono)', caretColor: 'var(--ink)' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.55' },
  '.cm-gutters': { backgroundColor: 'var(--panel)', color: 'var(--ink-muted)', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '&.cm-focused .cm-activeLine': { backgroundColor: 'var(--line-soft)' },
  '&.cm-focused': { outline: '2px solid var(--gold)', outlineOffset: '-2px' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
    backgroundColor: 'var(--selection) !important',
  },
  '.cm-line-error': { backgroundColor: 'var(--error-wash)', boxShadow: 'inset 3px 0 var(--error)' },
  '.cm-line-warning': {
    backgroundColor: 'var(--gold-wash)',
    boxShadow: 'inset 3px 0 var(--gold-ink)',
  },
  // The line the simulated chip reached, as in the read-only code list.
  '.cm-line-current': {
    backgroundColor: 'var(--gold-wash)',
    boxShadow: 'inset 3px 0 var(--gold)',
  },
  '.cm-gutterElement.cm-stoppable': { cursor: 'pointer' },
  '.cm-gutterElement.cm-stoppable:hover': { color: 'var(--ink)', textDecoration: 'underline' },
  '.cm-gutterElement.cm-breakpoint': {
    color: 'var(--paper)',
    backgroundColor: 'var(--error)',
    borderRadius: '3px',
    fontWeight: '700',
  },
});

/** The running line and breakpoints, for the board's Code tab (the logic lab has neither). */
interface LineState {
  current: number | null;
  breakpoints: number[];
  stoppable: number[];
}
const setLines = StateEffect.define<LineState>();
const lineState = StateField.define<LineState>({
  create: () => ({ current: null, breakpoints: [], stoppable: [] }),
  update(value, tr) {
    for (const e of tr.effects) if (e.is(setLines)) return e.value;
    return value;
  },
});
const currentLine = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    const next = value.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setLines)) continue;
      const n = e.value.current;
      if (!n || n > tr.state.doc.lines) return Decoration.none;
      const line = tr.state.doc.line(n);
      return Decoration.set([Decoration.line({ class: 'cm-line-current' }).range(line.from)]);
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});
class LineClass extends GutterMarker {
  constructor(readonly elementClass: string) {
    super();
  }
}
const breakpointClass = new LineClass('cm-breakpoint');
const stoppableClass = new LineClass('cm-stoppable');
const gutterClasses = StateField.define<RangeSet<GutterMarker>>({
  create: () => RangeSet.empty,
  update(value, tr) {
    let next = value.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setLines)) continue;
      const b = new RangeSetBuilder<GutterMarker>();
      const bps = new Set(e.value.breakpoints);
      for (const n of [...new Set([...e.value.stoppable, ...bps])].sort((a, c) => a - c)) {
        if (n > tr.state.doc.lines) continue;
        b.add(
          tr.state.doc.line(n).from,
          tr.state.doc.line(n).from,
          bps.has(n) ? breakpointClass : stoppableClass,
        );
      }
      next = b.finish();
    }
    return next;
  },
  provide: (f) => gutterLineClass.from(f),
});

/** Marked lines: the editor's copy of the build's messages. */
const setMarks = StateEffect.define<LineMark[]>();
const marks = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    let next = value.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setMarks)) continue;
      const b = new RangeSetBuilder<Decoration>();
      const byLine = new Map<number, LineMark['severity']>();
      for (const d of e.value) {
        if (!d.line || d.severity === 'note') continue;
        if (byLine.get(d.line) !== 'error') byLine.set(d.line, d.severity);
      }
      for (const [n, sev] of [...byLine].sort((a, c) => a[0] - c[0])) {
        if (n > tr.state.doc.lines) continue;
        const line = tr.state.doc.line(n);
        b.add(line.from, line.from, Decoration.line({ class: `cm-line-${sev}` }));
      }
      next = b.finish();
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

/**
 * The code editor of the logic lab (Verilog) and the board's Code tab (Arduino C++). Tab is left
 * to the browser so the keyboard can move on; Ctrl/Cmd+Enter builds, and so does Ctrl/Cmd+S when
 * `onSave` is given. With `lines`, it also shows the line the chip reached and its breakpoints:
 * click a line number, or press F9 on a line, to set or clear one.
 */
export function CodeEditor({
  docKey,
  language,
  value,
  onChange,
  onBuild,
  diagnostics,
  label,
  viewRef,
  lines,
  onToggleBreakpoint,
  onSave,
}: {
  /** Changes when another module is opened; the editor then starts from `value` afresh. */
  docKey: string;
  /** CodeMirror's legacy mode for the language (Verilog, C++). */
  language: StreamParser<unknown>;
  value: string;
  onChange: (v: string) => void;
  onBuild: () => void;
  diagnostics: LineMark[];
  label: string;
  viewRef?: React.RefObject<EditorView | null>;
  /** The running line and breakpoints; `stoppable` lines are the ones that can take one. */
  lines?: LineState;
  onToggleBreakpoint?: (line: number) => void;
  onSave?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const handlers = useRef({ onChange, onBuild, onToggleBreakpoint, onSave });
  useEffect(() => {
    handlers.current = { onChange, onBuild, onToggleBreakpoint, onSave };
  });
  /** Sets or clears a breakpoint on line `n`, if the program can stop there. */
  const toggleAt = (v: EditorView, n: number) => {
    const st = v.state.field(lineState);
    if (!handlers.current.onToggleBreakpoint || !st.stoppable.includes(n)) return false;
    handlers.current.onToggleBreakpoint(n);
    return true;
  };

  // A new editor per module, so undo history never crosses from one module to another.
  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers({
            domEventHandlers: {
              mousedown: (v, block) => toggleAt(v, v.state.doc.lineAt(block.from).number),
            },
          }),
          lineState,
          currentLine,
          gutterClasses,
          history(),
          bracketMatching(),
          highlightActiveLine(),
          StreamLanguage.define(language),
          syntaxHighlighting(highlight),
          theme,
          marks,
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({ 'aria-label': label }),
          keymap.of([
            { key: 'Mod-Enter', run: () => (handlers.current.onBuild(), true) },
            {
              key: 'Mod-s',
              preventDefault: true,
              run: () => {
                if (!handlers.current.onSave) return false;
                handlers.current.onSave();
                return true;
              },
            },
            {
              key: 'F9',
              run: (v) => toggleAt(v, v.state.doc.lineAt(v.state.selection.main.head).number),
            },
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) handlers.current.onChange(u.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = v;
    if (viewRef) viewRef.current = v;
    return () => {
      v.destroy();
      view.current = null;
      if (viewRef) viewRef.current = null;
    };
    // `value` is only the starting text; later changes come from the editor itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey]);

  // "Reset to original" and similar replace the text from outside.
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value)
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({ effects: setMarks.of(diagnostics) });
  }, [diagnostics, docKey]);

  // The running line follows the chip, and stays in view as it moves.
  const current = lines?.current ?? null;
  const bpKey = lines?.breakpoints.join(',') ?? '';
  const stopKey = lines?.stoppable.join(',') ?? '';
  useEffect(() => {
    const v = view.current;
    if (!v || !lines) return;
    const effects: StateEffect<unknown>[] = [setLines.of(lines)];
    if (current && current <= v.state.doc.lines)
      effects.push(EditorView.scrollIntoView(v.state.doc.line(current).from, { y: 'nearest' }));
    v.dispatch({ effects });
    // `lines` is rebuilt on every render; its keys say when it really changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, bpKey, stopKey, docKey]);

  return <div ref={host} className="code-editor-host" />;
}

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
  keymap,
  lineNumbers,
  highlightActiveLine,
  type DecorationSet,
} from '@codemirror/view';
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
 * to the browser so the keyboard can move on; Ctrl/Cmd+Enter builds.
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
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const handlers = useRef({ onChange, onBuild });
  useEffect(() => {
    handlers.current = { onChange, onBuild };
  });

  // A new editor per module, so undo history never crosses from one module to another.
  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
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

  return <div ref={host} className="code-editor-host" />;
}

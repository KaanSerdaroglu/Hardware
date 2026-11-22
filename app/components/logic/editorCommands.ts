import { EditorView } from '@codemirror/view';

/** Moves the cursor to a line and shows it, for "go to line" from the messages. */
export function revealLine(view: EditorView, line: number) {
  const l = view.state.doc.line(Math.min(Math.max(1, line), view.state.doc.lines));
  view.dispatch({
    selection: { anchor: l.from },
    effects: EditorView.scrollIntoView(l.from, { y: 'center' }),
  });
  view.focus();
}

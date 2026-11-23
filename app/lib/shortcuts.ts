/**
 * Single-key shortcuts (P, T, `) must never fire while the learner is typing: in the code
 * editor, a text box or a menu, or with a modifier held (those belong to the browser).
 */
export function isShortcut(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented) return false;
  const el = e.target instanceof Element ? e.target : null;
  if (!el) return true;
  if (el.closest('input, textarea, select, [contenteditable], .cm-editor, [role="dialog"]'))
    return false;
  return true;
}

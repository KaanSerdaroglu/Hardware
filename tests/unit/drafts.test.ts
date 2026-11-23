import { describe, expect, it } from 'vitest';
import { clearDraft, getDraft, hasDrafts, setDraft } from '../../app/lib/compile/drafts';

describe('unsaved drafts in the Code tab', () => {
  it('keeps a draft only while it differs from the saved text', () => {
    setDraft('demo:blink', 'changed', 'original');
    expect(getDraft('demo:blink')).toBe('changed');
    expect(hasDrafts()).toBe(true);
    // Typed back to the saved text: no unsaved changes left.
    setDraft('demo:blink', 'original', 'original');
    expect(getDraft('demo:blink')).toBeUndefined();
    expect(hasDrafts()).toBe(false);
  });

  it('keeps one draft per program, and clears one at a time', () => {
    setDraft('demo:blink', 'a', 'x');
    setDraft('mine', 'b', 'y');
    clearDraft('demo:blink');
    expect(getDraft('demo:blink')).toBeUndefined();
    expect(getDraft('mine')).toBe('b');
    clearDraft('mine');
    expect(hasDrafts()).toBe(false);
  });

  it('asks before the page is left with unsaved changes', () => {
    setDraft('mine', 'b', 'y');
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    clearDraft('mine');
    const calm = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(calm);
    expect(calm.defaultPrevented).toBe(false);
  });
});

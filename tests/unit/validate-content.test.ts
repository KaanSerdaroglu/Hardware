import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateContent } from '../../tools/lib/validate-content';

const fixture = (name: string) => resolve(__dirname, '../fixtures', name);

describe('validateContent', () => {
  it('passes the valid sample content', () => {
    const report = validateContent(fixture('content-valid'));
    expect(report.errors).toEqual([]);
    expect(report.counts).toEqual({
      datasheets: 1,
      boards: 0,
      parts: 1,
      pins: 0,
      chips: 1,
      lessons: 1,
      askQuestions: 0,
    });
  });

  it('reports every problem in the invalid sample content', () => {
    const { errors } = validateContent(fixture('content-invalid'));
    const all = errors.join('\n');
    expect(all).toMatch(/file name must match id "crystal"/);
    expect(all).toMatch(/unknown datasheet "missing-doc"/);
    expect(all).toMatch(/page 99 is past the end/);
    expect(all).toMatch(/at least one citation/);
  });

  it('checks pin cards: real pins, one card per pin, every pin covered, every paragraph cited', () => {
    const { errors } = validateContent(fixture('content-pins'));
    const all = errors.join('\n');
    expect(all).toMatch(/"H9\.1" is not a header pin of demo-board/);
    expect(all).toMatch(/"H1\.1" is also explained by pin-a/);
    expect(all).toMatch(/no card explains H1\.3 \(C\)/);
    expect(all).toMatch(/pin-b\.md: paragraph 2 cites \[3\], but there are 2 citations/);
    expect(all).toMatch(/pin-b\.md: citation \[2\] is never used/);
  });

  it('flags a paragraph without a citation marker', () => {
    const { errors } = validateContent(fixture('content-pins'));
    // Paragraph 2 of pin-b has a marker ([3]), so only a paragraph with none at all is flagged.
    expect(errors.some((e) => /paragraph \d+ has no citation marker/.test(e))).toBe(false);
    const { errors: partErrors } = validateContent(fixture('content-invalid'));
    expect(partErrors.join('\n')).toMatch(/wrong-name\.md: paragraph 1 has no citation marker/);
  });

  it('checks quotes against extracted page text when it is available', () => {
    const pages = ['Here PIN A IS THE-\nfirst one.', 'Nothing here.'];
    const ok = validateContent(fixture('content-pins'), {
      textOf: (id) => (id === 'demo-doc' ? { id, sha256: '', pages } : undefined),
    });
    expect(ok.errors.join('\n')).not.toMatch(/quote not found/);
    const moved = validateContent(fixture('content-pins'), {
      textOf: (id) => ({ id, sha256: '', pages: [...pages].reverse() }),
    });
    expect(moved.errors.join('\n')).toMatch(/quote not found on page 1 of "demo-doc"/);
  });

  it('accepts the real content folder', () => {
    expect(validateContent(resolve(__dirname, '../../content')).errors).toEqual([]);
  });
});

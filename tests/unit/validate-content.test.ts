import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateContent } from '../../tools/lib/validate-content';

const fixture = (name: string) => resolve(__dirname, '../fixtures', name);

describe('validateContent', () => {
  it('passes the valid sample content', () => {
    const report = validateContent(fixture('content-valid'));
    expect(report.errors).toEqual([]);
    expect(report.counts).toEqual({ datasheets: 1, boards: 0, parts: 1, chips: 1, lessons: 1 });
  });

  it('reports every problem in the invalid sample content', () => {
    const { errors } = validateContent(fixture('content-invalid'));
    const all = errors.join('\n');
    expect(all).toMatch(/file name must match id "crystal"/);
    expect(all).toMatch(/unknown datasheet "missing-doc"/);
    expect(all).toMatch(/page 99 is past the end/);
    expect(all).toMatch(/at least one citation/);
  });

  it('accepts the real content folder', () => {
    expect(validateContent(resolve(__dirname, '../../content')).errors).toEqual([]);
  });
});

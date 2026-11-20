import { describe, expect, it } from 'vitest';
import { parseFrontmatter } from '../../app/lib/frontmatter';
import {
  ChipModelSchema,
  CitationSchema,
  DatasheetRegistrySchema,
  PartCardMetaSchema,
} from '../../app/schemas';

describe('frontmatter', () => {
  it('splits YAML front matter from the body', () => {
    const { data, body } = parseFrontmatter('---\nid: x\n---\n\nHello\n');
    expect(data).toEqual({ id: 'x' });
    expect(body).toBe('Hello');
  });

  it('rejects files without front matter', () => {
    expect(() => parseFrontmatter('Hello')).toThrow(/front matter/);
  });
});

describe('schemas', () => {
  it('accepts a valid citation and rejects page 0', () => {
    expect(CitationSchema.safeParse({ doc: 'atmega328p', page: 12 }).success).toBe(true);
    expect(CitationSchema.safeParse({ doc: 'atmega328p', page: 0 }).success).toBe(false);
  });

  it('requires at least one citation on a part card', () => {
    const base = {
      id: 'y1',
      board: 'arduino-uno',
      name: 'Crystal',
      refdes: ['Y1'],
      category: 'clock',
      summary: 'Keeps time.',
      status: 'draft',
    };
    expect(PartCardMetaSchema.safeParse({ ...base, citations: [] }).success).toBe(false);
    expect(
      PartCardMetaSchema.safeParse({ ...base, citations: [{ doc: 'x', page: 1 }] }).success,
    ).toBe(true);
  });

  it('only allows hosting redistributable datasheets', () => {
    const doc = {
      id: 'a',
      title: 'A',
      manufacturer: 'M',
      parts: ['A1'],
      url: 'https://example.com/a.pdf',
      pages: 10,
      licenseNote: 'n',
      file: 'generated/datasheets/a.pdf',
    };
    expect(DatasheetRegistrySchema.safeParse([{ ...doc, license: 'link-only' }]).success).toBe(
      false,
    );
    expect(
      DatasheetRegistrySchema.safeParse([{ ...doc, license: 'redistributable' }]).success,
    ).toBe(true);
  });

  it('catches dangling register references and bits outside the register', () => {
    const chip = {
      id: 'c',
      name: 'C',
      package: 'DIP',
      datasheet: 'd',
      blocks: [
        {
          id: 'b',
          name: 'B',
          kind: 'gpio',
          summary: 's',
          body: 'b',
          registers: ['nope'],
          pins: [],
          citations: [{ doc: 'd', page: 1 }],
        },
      ],
      registers: [
        {
          id: 'r',
          name: 'R',
          address: '0x20',
          size: 8,
          block: 'b',
          description: 'd',
          bits: [{ bit: 9, name: 'X', description: 'x', access: 'RW' }],
          citations: [{ doc: 'd', page: 1 }],
        },
      ],
      pins: [],
    };
    const result = ChipModelSchema.safeParse(chip);
    expect(result.success).toBe(false);
    const messages = result.error?.issues.map((i) => i.message).join('\n');
    expect(messages).toMatch(/unknown register "nope"/);
    expect(messages).toMatch(/bit 9 outside/);
  });
});

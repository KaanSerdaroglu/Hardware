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

  const chipWith = (bits: unknown[], extra: Record<string, unknown> = {}) => ({
    id: 'c',
    name: 'C',
    package: 'DIP',
    datasheet: 'd',
    pinout: { doc: 'd', page: 1 },
    blocks: [
      {
        id: 'b',
        name: 'B',
        kind: 'gpio',
        summary: 's',
        body: 'b [1]',
        registers: ['r'],
        pins: [],
        layout: { x: 0, y: 0, w: 1, h: 1 },
        citations: [{ doc: 'd', page: 1 }],
        inDepth: { body: 'more [1]', citations: [{ doc: 'd', page: 2 }] },
        status: 'draft',
      },
    ],
    registers: [
      {
        id: 'r',
        name: 'R',
        title: 'Register R',
        address: '0x20',
        size: 8,
        block: 'b',
        description: 'd',
        inDepth: { description: 'more' },
        // Fields get a reset value of all zeros unless the test gives one.
        bits: bits.map((f) => {
          const field = f as { width?: number; reset?: string };
          return { reset: '0'.repeat(field.width ?? 1), ...field };
        }),
        citations: [{ doc: 'd', page: 1 }],
      },
    ],
    pins: [],
    ...extra,
  });
  const messages = (chip: unknown) => {
    const result = ChipModelSchema.safeParse(chip);
    return result.success ? '' : result.error.issues.map((i) => i.message).join('\n');
  };

  it('accepts a register whose every bit is explained once', () => {
    const bits = [
      { bit: 4, width: 4, reserved: true, description: 'Unused.', access: 'R' },
      { bit: 0, width: 4, name: 'X[3:0]', description: 'x', access: 'RW' },
    ];
    expect(messages(chipWith(bits))).toBe('');
  });

  it('catches dangling register references and bits outside the register', () => {
    const chip = chipWith([{ bit: 9, name: 'X', description: 'x', access: 'RW' }]);
    chip.blocks[0]!.registers = ['r', 'nope'];
    const all = messages(chip);
    expect(all).toMatch(/unknown register "nope"/);
    expect(all).toMatch(/bit 9 outside/);
  });

  it('requires every bit to be explained exactly once', () => {
    const all = messages(
      chipWith([
        { bit: 0, width: 7, name: 'X[6:0]', description: 'x', access: 'RW' },
        { bit: 6, name: 'Y', description: 'y', access: 'RW' },
      ]),
    );
    expect(all).toMatch(/R: bit 6 listed twice/);
    expect(all).toMatch(/R: bit 7 is not explained/);
  });

  it('needs a name on every field that is not reserved', () => {
    expect(messages(chipWith([{ bit: 0, width: 8, description: 'x', access: 'RW' }]))).toMatch(
      /needs a name unless it is reserved/,
    );
  });

  it('needs one reset character per bit, and settings rows as wide as their bits', () => {
    const all = messages(
      chipWith([
        { bit: 4, width: 4, reserved: true, description: 'Unused.', access: 'R', reset: '00' },
        {
          bit: 0,
          width: 4,
          name: 'X[3:0]',
          description: 'x',
          access: 'RW',
          settings: [
            {
              bits: ['X3', 'X2'],
              rows: [{ value: '011', effect: 'too wide' }],
              citation: { doc: 'd', page: 1 },
            },
          ],
        },
      ]),
    );
    expect(all).toMatch(/reset needs one character per bit/);
    expect(all).toMatch(/every row needs one 0 or 1 per bit/);
  });
});

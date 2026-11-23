import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkBitTable, validateContent } from '../../tools/lib/validate-content';
import type { ChipRegister } from '../../app/schemas';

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
      circuitLessons: 0,
      askQuestions: 0,
      sketches: 0,
      logicStarters: 0,
      logicLessons: 0,
    });
  });

  it('rejects circuit lessons with unknown circuits, components or uncited text', () => {
    const dir = mkdtempSync(join(tmpdir(), 'content-'));
    cpSync(fixture('content-valid'), dir, { recursive: true });
    mkdirSync(join(dir, 'circuit/lessons'), { recursive: true });
    const step = (id: string, extra: object) => ({ id, title: id, body: 'Text.', ...extra });
    const lesson = (id: string, steps: object[]) =>
      writeFileSync(
        join(dir, `circuit/lessons/${id}.json`),
        JSON.stringify({
          id,
          title: id,
          summary: 'Broken on purpose.',
          order: 1,
          status: 'draft',
          steps,
        }),
      );
    lesson('wrong-names', [
      step('one', { profiles: ['led'], load: 'No such circuit' }),
      step('two', { profiles: ['led'], load: 'Powered LED', select: 'ghost', body: 'See [2].' }),
    ]);
    lesson('uncited', [step('one', { load: 'Powered LED' }), step('two', {})]);
    const errors = validateContent(dir).errors.join('\n');
    expect(errors).toContain('"No such circuit" is not an example circuit');
    expect(errors).toContain('"ghost" is not a component of the loaded circuit');
    expect(errors).toContain('cites [2], but there are 0 citations');
    expect(errors).toContain('every step cites a datasheet page or a cited model profile');
    rmSync(dir, { recursive: true, force: true });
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

  it('checks logic-lab starters and messages', () => {
    const all = validateContent(fixture('content-logic')).errors.join('\n');
    expect(all).toMatch(/blinky\.json: file name must match id "counter"/);
    expect(all).toMatch(/counter\.v is not next to it/);
    expect(all).toMatch(/blinky\.json: paragraph 1 has no citation marker/);
    expect(all).toMatch(/unknown code source "nope-manual"/);
    expect(all).toMatch(/related block "demo-chip\/timer9" is not in a chip/);
    expect(all).toMatch(/no text for message "missing-semicolon"/);
    expect(all).toMatch(/"made-up" is not a message the lab can show/);
    expect(all).toMatch(/made-up: paragraph 1 has no citation marker/);
  });

  it('accepts the real content folder', () => {
    expect(validateContent(resolve(__dirname, '../../content')).errors).toEqual([]);
  });

  it('checks a chip against the board: cited block text and pins that match the CAD file', () => {
    const all = validateContent(fixture('content-chip')).errors.join('\n');
    expect(all).toMatch(/block port-b: paragraph 1 has no citation marker/);
    expect(all).toMatch(/pin 1 is PB4 in chip demo-chip but \(SCK\)PB5 in the CAD file/);
    expect(all).toMatch(/chip demo-chip has no pin 3 \(\(RXD\)PD0 in the CAD file\)/);
    // A supply pin with the same role on both sides is fine.
    expect(all).not.toMatch(/pin 2 /);
  });

  it('compares register bits with the datasheet bit table: names, access and reset', () => {
    const page = [
      'Bit 7 6 5 4 3 2 1 0',
      '0x25 (0x45) FOC0A FOC0B – – WGM02 CS02 CS01 CS00 TCCR0B',
      'Read/Write W W R R R/W R/W R/W R/W',
      'Initial Value 0 0 0 0 0 0 0 0',
    ].join('\n');
    const field = (
      bit: number,
      name: string | undefined,
      access: 'R' | 'W' | 'RW',
      reset = '0',
    ) => ({
      bit,
      width: 1,
      ...(name ? { name } : { reserved: true }),
      description: 'd',
      access,
      reset,
    });
    const reg = (bits: ReturnType<typeof field>[]): ChipRegister => ({
      id: 'tccr0b',
      name: 'TCCR0B',
      title: 't',
      address: '0x45',
      size: 8,
      block: 'timer0',
      description: 'd',
      inDepth: { description: 'd' },
      bits,
      citations: [{ doc: 'd', page: 1 }],
    });
    const right = [
      field(7, 'FOC0A', 'W'),
      field(6, 'FOC0B', 'W'),
      field(5, undefined, 'R'),
      field(4, undefined, 'R'),
      field(3, 'WGM02', 'RW'),
      field(2, 'CS02', 'RW'),
      field(1, 'CS01', 'RW'),
      field(0, 'CS00', 'RW'),
    ];
    expect(checkBitTable(reg(right), page)).toEqual([]);
    const wrong = [...right];
    wrong[5] = field(2, 'CS01', 'RW');
    wrong[6] = field(1, 'CS02', 'R', '1');
    expect(checkBitTable(reg(wrong), page)).toEqual([
      'bit 2 is "CS01" here but "CS02" in the datasheet',
      'bit 1 is "CS02" here but "CS01" in the datasheet',
      'bit 1 is R here but R/W in the datasheet',
      'bit 1 resets to 1 here but 0 in the datasheet',
    ]);
    // No table line for the register on the page: nothing to compare.
    expect(checkBitTable(reg(wrong), 'Some other page')).toEqual([]);
  });
});

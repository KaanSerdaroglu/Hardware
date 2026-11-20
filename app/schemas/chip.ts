import { z } from 'zod';
import { CitationSchema, IdSchema } from './common';

export const BlockKindSchema = z.enum([
  'core',
  'memory',
  'clock',
  'gpio',
  'timer',
  'adc',
  'serial',
  'interrupt',
  'power',
  'analog',
  'system',
]);

export const BitSchema = z.object({
  bit: z.number().int().min(0).max(15),
  name: z.string().min(1),
  description: z.string().min(1),
  access: z.enum(['R', 'W', 'RW']),
});

export const RegisterSchema = z.object({
  id: IdSchema,
  /** Name as printed in the datasheet, e.g. "TCCR0A". */
  name: z.string().min(1),
  /** Data-space address as a hex string, e.g. "0x44". */
  address: z.string().regex(/^0x[0-9A-F]+$/, 'use upper-case hex like 0x2B'),
  size: z.union([z.literal(8), z.literal(16)]),
  block: IdSchema,
  description: z.string().min(1),
  bits: z.array(BitSchema),
  citations: z.array(CitationSchema).min(1),
});

export const PinSchema = z.object({
  /** Port pin name, e.g. "PB5". */
  id: z.string().regex(/^[A-Z][A-Z0-9]*$/),
  /** Package pin number. */
  number: z.number().int().positive(),
  functions: z.array(z.string().min(1)),
  /** Arduino board pin label, e.g. "D13" or "A0". */
  boardPin: z.string().min(1).optional(),
});

export const BlockSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  kind: BlockKindSchema,
  summary: z.string().min(1).max(240),
  /** Longer explanation in Markdown. */
  body: z.string().min(1),
  registers: z.array(IdSchema),
  pins: z.array(z.string()),
  citations: z.array(CitationSchema).min(1),
});

export const ChipModelSchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1),
    package: z.string().min(1),
    /** Main datasheet id from the registry. */
    datasheet: IdSchema,
    blocks: z.array(BlockSchema).min(1),
    registers: z.array(RegisterSchema),
    pins: z.array(PinSchema),
  })
  .superRefine((chip, ctx) => {
    const blockIds = new Set(chip.blocks.map((b) => b.id));
    const registerIds = new Set(chip.registers.map((r) => r.id));
    const pinIds = new Set(chip.pins.map((p) => p.id));
    const dup = (ids: string[], path: string) => {
      const seen = new Set<string>();
      ids.forEach((id, i) => {
        if (seen.has(id))
          ctx.addIssue({ code: 'custom', path: [path, i], message: `duplicate id "${id}"` });
        seen.add(id);
      });
    };
    dup(
      chip.blocks.map((b) => b.id),
      'blocks',
    );
    dup(
      chip.registers.map((r) => r.id),
      'registers',
    );
    dup(
      chip.pins.map((p) => p.id),
      'pins',
    );
    chip.blocks.forEach((block, i) => {
      block.registers.forEach((r, j) => {
        if (!registerIds.has(r))
          ctx.addIssue({
            code: 'custom',
            path: ['blocks', i, 'registers', j],
            message: `unknown register "${r}"`,
          });
      });
      block.pins.forEach((p, j) => {
        if (!pinIds.has(p))
          ctx.addIssue({
            code: 'custom',
            path: ['blocks', i, 'pins', j],
            message: `unknown pin "${p}"`,
          });
      });
    });
    chip.registers.forEach((reg, i) => {
      if (!blockIds.has(reg.block))
        ctx.addIssue({
          code: 'custom',
          path: ['registers', i, 'block'],
          message: `unknown block "${reg.block}"`,
        });
      const bits = new Set<number>();
      reg.bits.forEach((b, j) => {
        if (b.bit >= reg.size)
          ctx.addIssue({
            code: 'custom',
            path: ['registers', i, 'bits', j],
            message: `bit ${b.bit} outside a ${reg.size}-bit register`,
          });
        if (bits.has(b.bit))
          ctx.addIssue({
            code: 'custom',
            path: ['registers', i, 'bits', j],
            message: `bit ${b.bit} listed twice`,
          });
        bits.add(b.bit);
      });
    });
  });

export type ChipModel = z.infer<typeof ChipModelSchema>;
export type ChipBlock = z.infer<typeof BlockSchema>;
export type ChipRegister = z.infer<typeof RegisterSchema>;
export type ChipPin = z.infer<typeof PinSchema>;

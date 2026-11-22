import { z } from 'zod';
import { CitationSchema, ContentStatusSchema, IdSchema } from './common';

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

/**
 * A datasheet table of what a setting does, e.g. the clock select bits CS02..CS00:
 * `bits` names the bits from high to low, each row's `value` gives them as 0s and 1s.
 */
export const SettingsTableSchema = z
  .object({
    /** When the meaning depends on something else, e.g. "Fast PWM mode". */
    title: z.string().min(1).optional(),
    bits: z.array(z.string().min(1)).min(1),
    rows: z
      .array(z.object({ value: z.string().regex(/^[01]+$/), effect: z.string().min(1) }))
      .min(1),
    citation: CitationSchema,
  })
  .refine((t) => t.rows.every((r) => r.value.length === t.bits.length), {
    message: 'every row needs one 0 or 1 per bit',
  });

/**
 * One field of a register: a single bit such as CS02, or several bits that hold one number,
 * such as TCNT0[7:0]. Reserved bits are listed too, so every bit of a register is explained.
 */
export const BitSchema = z
  .object({
    /** Lowest bit of the field. */
    bit: z.number().int().min(0).max(31),
    /** Number of bits in the field; 1 for a single bit. */
    width: z.number().int().min(1).max(32).default(1),
    /** Name as printed in the datasheet, e.g. "CS02" or "TCNT0[7:0]". Omitted for reserved bits. */
    name: z.string().min(1).optional(),
    reserved: z.boolean().optional(),
    description: z.string().min(1),
    access: z.enum(['R', 'W', 'RW']),
    /**
     * Value after reset, one character per bit from high to low: 0, 1, x (undefined, "N/A" in
     * the datasheet) or ? (depends on something else, e.g. a fuse; the description explains).
     */
    reset: z.string().regex(/^[01x?]+$/),
    /** What the setting does, when the field (with its neighbours) selects among options. */
    settings: z.array(SettingsTableSchema).optional(),
  })
  .refine((b) => b.reserved || b.name, { message: 'a field needs a name unless it is reserved' })
  .refine((b) => b.reset.length === b.width, {
    message: 'reset needs one character per bit of the field',
  });

export const RegisterSchema = z.object({
  id: IdSchema,
  /** Name as printed in the datasheet, e.g. "TCCR0A". 16-bit pairs use the combined name, e.g. "TCNT1". */
  name: z.string().min(1),
  /** The datasheet's full name, e.g. "Timer/Counter Control Register A". */
  title: z.string().min(1),
  /**
   * Address as a hex string: the data-space address on the AVR, e.g. "0x44" (the low byte for
   * 16-bit registers); the bus address on the RP2040, e.g. "0xD0000010".
   */
  address: z.string().regex(/^0x[0-9A-F]+$/, 'use upper-case hex like 0x2B'),
  size: z.union([z.literal(8), z.literal(16), z.literal(32)]),
  block: IdSchema,
  description: z.string().min(1),
  /** The In depth reading level: a fuller, more technical description. */
  inDepth: z.object({
    description: z.string().min(1),
    /** Sources beyond the register's own `citations`. */
    citations: z.array(CitationSchema).optional(),
  }),
  bits: z.array(BitSchema).min(1),
  citations: z.array(CitationSchema).min(1),
});

export const PinSchema = z.object({
  /**
   * Name in the datasheet's pinout or the board's schematic: a port pin such as "PB5" or
   * "GPIO25", or a supply pin such as "AVCC" or "USB_VDD".
   */
  name: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
  /** Package pin number. */
  number: z.number().int().positive(),
  /** Other functions of the pin, from the datasheet's pinout, e.g. ["SCK", "PCINT5"]. */
  functions: z.array(z.string().min(1)),
});

/** Where a block sits on the chip diagram, in grid cells (12 columns). */
export const BlockLayoutSchema = z.object({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1),
  h: z.number().int().min(1),
});

export const BlockSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  kind: BlockKindSchema,
  summary: z.string().min(1).max(240),
  /** Paragraphs, each ending with citation markers such as [1] (same format as part cards). */
  body: z.string().min(1),
  registers: z.array(IdSchema),
  /** Pin names, e.g. "PB5". */
  pins: z.array(z.string()),
  layout: BlockLayoutSchema,
  citations: z.array(CitationSchema).min(1),
  /** The In depth reading level, with its own citations (same text rules as `body`). */
  inDepth: z.object({
    body: z.string().min(1),
    citations: z.array(CitationSchema).min(1),
  }),
  /** Review state of the block's texts, both levels and its registers. */
  status: ContentStatusSchema,
});

export const ChipModelSchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1),
    package: z.string().min(1),
    /** Main datasheet id from the registry. */
    datasheet: IdSchema,
    /** The pinout drawing the pin names and functions come from. */
    pinout: CitationSchema,
    /** The label of the bus line across the block diagram, e.g. "8-bit data bus". */
    bus: z.string().min(1).optional(),
    blocks: z.array(BlockSchema).min(1),
    registers: z.array(RegisterSchema),
    pins: z.array(PinSchema),
  })
  .superRefine((chip, ctx) => {
    const blockIds = new Set(chip.blocks.map((b) => b.id));
    const registerIds = new Set(chip.registers.map((r) => r.id));
    const pinNames = new Set(chip.pins.map((p) => p.name));
    const dup = (ids: (string | number)[], path: string) => {
      const seen = new Set<string | number>();
      ids.forEach((id, i) => {
        if (seen.has(id))
          ctx.addIssue({ code: 'custom', path: [path, i], message: `duplicate "${id}"` });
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
      chip.registers.map((r) => r.address),
      'registers',
    );
    dup(
      chip.pins.map((p) => p.number),
      'pins',
    );
    const owner = new Map<string, string>();
    chip.blocks.forEach((block, i) => {
      block.registers.forEach((r, j) => {
        if (!registerIds.has(r))
          ctx.addIssue({
            code: 'custom',
            path: ['blocks', i, 'registers', j],
            message: `unknown register "${r}"`,
          });
        else if (owner.has(r))
          ctx.addIssue({
            code: 'custom',
            path: ['blocks', i, 'registers', j],
            message: `register "${r}" is also listed by block "${owner.get(r)}"`,
          });
        owner.set(r, block.id);
      });
      block.pins.forEach((p, j) => {
        if (!pinNames.has(p))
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
      else if (owner.get(reg.id) !== reg.block)
        ctx.addIssue({
          code: 'custom',
          path: ['registers', i, 'block'],
          message: `block "${reg.block}" does not list register "${reg.id}"`,
        });
      // Every bit is explained exactly once.
      const covered = new Array<number>(reg.size).fill(0);
      reg.bits.forEach((b, j) => {
        for (let k = b.bit; k < b.bit + b.width; k++) {
          if (k >= reg.size)
            ctx.addIssue({
              code: 'custom',
              path: ['registers', i, 'bits', j],
              message: `bit ${k} outside a ${reg.size}-bit register`,
            });
          else covered[k]!++;
        }
      });
      covered.forEach((n, k) => {
        if (n === 0)
          ctx.addIssue({
            code: 'custom',
            path: ['registers', i, 'bits'],
            message: `${reg.name}: bit ${k} is not explained`,
          });
        if (n > 1)
          ctx.addIssue({
            code: 'custom',
            path: ['registers', i, 'bits'],
            message: `${reg.name}: bit ${k} listed twice`,
          });
      });
    });
  });

export type ChipModel = z.infer<typeof ChipModelSchema>;
export type ChipBlock = z.infer<typeof BlockSchema>;
export type ChipRegister = z.infer<typeof RegisterSchema>;
export type ChipBit = z.infer<typeof BitSchema>;
export type ChipPin = z.infer<typeof PinSchema>;
export type BlockLayout = z.infer<typeof BlockLayoutSchema>;
export type SettingsTable = z.infer<typeof SettingsTableSchema>;

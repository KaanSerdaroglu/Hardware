import { z } from 'zod';
import { CitationSchema, ContentStatusSchema, IdSchema } from './common';

export const PartCategorySchema = z.enum([
  'microcontroller',
  'usb-interface',
  'power',
  'clock',
  'connector',
  'passive',
  'indicator',
  'protection',
  'analog',
  'mechanical',
  'other',
]);

/** Front matter of a part card: content/parts/<board>/<id>.md */
export const PartCardMetaSchema = z.object({
  id: IdSchema,
  board: IdSchema,
  name: z.string().min(1),
  /** Reference designators as in the CAD file, e.g. ["U1"], ["C1", "C2"] or ["RESET-EN"]. */
  refdes: z.array(z.string().regex(/^[A-Z][A-Z0-9_-]*$/)).min(1),
  category: PartCategorySchema,
  /** One sentence shown in lists and tooltips. */
  summary: z.string().min(1).max(200),
  /** Manufacturer part number, when the part has one. */
  mpn: z.string().min(1).optional(),
  /** Id of a chip model in content/chips/, for parts that open the chip explorer. */
  chip: IdSchema.optional(),
  status: ContentStatusSchema,
  citations: z.array(CitationSchema).min(1, 'every part card needs at least one citation'),
});

export type PartCardMeta = z.infer<typeof PartCardMetaSchema>;

export type PartCard = PartCardMeta & {
  /** Markdown body of the card. */
  body: string;
};

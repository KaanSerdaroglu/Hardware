import { z } from 'zod';
import { CitationSchema, ContentStatusSchema, IdSchema } from './common';

/**
 * Front matter of a pin card: content/pins/<board>/<id>.md
 *
 * One card explains one signal and can cover several header pins that carry it, for example
 * every GND pin, or D13 and SCK on the ICSP header.
 */
export const PinCardMetaSchema = z.object({
  id: IdSchema,
  board: IdSchema,
  /** Title shown on the card, e.g. "D13" or "Ground". */
  name: z.string().min(1),
  /** Header pins this card explains, as "REFDES.PAD" (pad 1 first), e.g. ["IOH.6"]. */
  pins: z.array(z.string().regex(/^[A-Z][A-Z0-9]*\.[0-9]+$/, 'must look like "IOH.6"')).min(1),
  /** One sentence shown in lists and tooltips. */
  summary: z.string().min(1).max(200),
  status: ContentStatusSchema,
  citations: z.array(CitationSchema).min(1, 'every pin card needs at least one citation'),
});

export type PinCardMeta = z.infer<typeof PinCardMetaSchema>;

export type PinCard = PinCardMeta & {
  /** Markdown body of the card. */
  body: string;
};

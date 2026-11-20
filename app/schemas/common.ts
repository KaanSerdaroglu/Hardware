import { z } from 'zod';

/** Lower-case kebab-case identifier used for every piece of content. */
export const IdSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be lower-case kebab-case, e.g. "atmega328p"');

/**
 * A pointer to the exact place in a datasheet that backs a claim.
 * Every explanation in the app carries at least one of these.
 */
export const CitationSchema = z.object({
  /** Id of a document in content/datasheets/registry.json */
  doc: IdSchema,
  /** 1-based PDF page number (as shown by a PDF viewer, not the printed page label). */
  page: z.number().int().positive(),
  /** Section heading, to help a reader find the passage. */
  section: z.string().min(1).optional(),
  /** A short verbatim excerpt, used to highlight the passage in the PDF viewer. */
  quote: z.string().min(1).max(300).optional(),
});

export type Citation = z.infer<typeof CitationSchema>;

export const ContentStatusSchema = z.enum(['draft', 'checked']);
export type ContentStatus = z.infer<typeof ContentStatusSchema>;

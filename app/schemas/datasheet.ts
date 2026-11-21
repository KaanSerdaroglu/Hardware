import { z } from 'zod';
import { IdSchema } from './common';

/**
 * How a datasheet may be used:
 * - redistributable: the PDF may be hosted with the app
 * - link-only: the app links to the maker's URL and keeps only page numbers and short excerpts
 * - unknown: treated as link-only until checked
 */
export const DatasheetLicenseSchema = z.enum(['redistributable', 'link-only', 'unknown']);

export const DatasheetDocSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  manufacturer: z.string().min(1),
  /** Part numbers this document covers, e.g. ["ATmega328P"]. */
  parts: z.array(z.string().min(1)).min(1),
  /** Official download URL. */
  url: z.url({ protocol: /^https$/ }),
  /** Path under public/ when the PDF is hosted with the app. */
  file: z.string().min(1).optional(),
  /** Document revision as printed on the datasheet, e.g. "DS40002061B". */
  revision: z.string().min(1).optional(),
  pages: z.number().int().positive(),
  /** SHA-256 of the exact PDF the citations were checked against. */
  sha256: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  license: DatasheetLicenseSchema,
  licenseNote: z.string().min(1),
});

export const DatasheetRegistrySchema = z.array(DatasheetDocSchema).superRefine((docs, ctx) => {
  const seen = new Set<string>();
  docs.forEach((doc, i) => {
    if (seen.has(doc.id)) {
      ctx.addIssue({ code: 'custom', path: [i, 'id'], message: `duplicate id "${doc.id}"` });
    }
    seen.add(doc.id);
    if (doc.file && doc.license !== 'redistributable') {
      ctx.addIssue({
        code: 'custom',
        path: [i, 'file'],
        message: 'only redistributable datasheets may be hosted with the app',
      });
    }
  });
});

export type DatasheetDoc = z.infer<typeof DatasheetDocSchema>;
export type DatasheetRegistry = z.infer<typeof DatasheetRegistrySchema>;

/** One retrievable passage of a datasheet, produced offline by tools/ and used by Ask. */
export const DatasheetChunkSchema = z.object({
  id: z.string().min(1),
  doc: IdSchema,
  page: z.number().int().positive(),
  section: z.string(),
  text: z.string().min(1),
});

export type DatasheetChunk = z.infer<typeof DatasheetChunkSchema>;

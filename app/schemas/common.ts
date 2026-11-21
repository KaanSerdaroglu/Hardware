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

/**
 * A pointer into source code that backs a claim about software, such as what Arduino's
 * digitalWrite() does to the chip's registers. Files and lines are those of the pinned version.
 */
export const CodeCitationSchema = z.object({
  /** Id of a code source in content/code-sources.json, e.g. "arduino-avr-core". */
  source: IdSchema,
  /** Path inside that source, e.g. "cores/arduino/wiring_digital.c". */
  file: z.string().regex(/^[\w./-]+$/),
  /** First and last line, 1-based. */
  lines: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  /** A short verbatim excerpt from those lines. */
  quote: z.string().min(1).max(300).optional(),
});
export type CodeCitation = z.infer<typeof CodeCitationSchema>;

/** Either kind of citation: a datasheet page or a range of source lines. */
export const AnyCitationSchema = z.union([CitationSchema, CodeCitationSchema]);
export type AnyCitation = z.infer<typeof AnyCitationSchema>;
export const isCodeCitation = (c: AnyCitation): c is CodeCitation => 'source' in c;

/** A body of source code that can be cited: content/code-sources.json */
export const CodeSourceSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  version: z.string().min(1),
  /** Where a file is shown online; the file path is appended. */
  url: z.url({ protocol: /^https$/ }),
  /** Where the same files are on disk, relative to the repository (checked when present). */
  local: z.string().min(1),
  license: z.string().min(1),
});
export type CodeSource = z.infer<typeof CodeSourceSchema>;

export const ContentStatusSchema = z.enum(['draft', 'checked']);
export type ContentStatus = z.infer<typeof ContentStatusSchema>;

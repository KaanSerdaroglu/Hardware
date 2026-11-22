import { z } from 'zod';
import { AnyCitationSchema, ContentStatusSchema, IdSchema } from './common';

/** A starter module for the logic lab: content/logic/starters/<id>.json next to <id>.v */
export const LogicStarterSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  /** The Verilog file beside this one. */
  file: z.string().regex(/^[a-z0-9-]+\.v$/),
  order: z.number().int(),
  summary: z.string().min(1).max(240),
  /** Paragraphs ending in citation markers, like part cards. */
  body: z.string().min(1),
  citations: z.array(AnyCitationSchema).min(1),
  /** A suggestion for something to change; an instruction, not an explanation. */
  tryThis: z.string().min(1),
  /**
   * Chip blocks that work the same way; their cards link back. The name is the block's own
   * (checked), so the lab can name it without loading the chip model.
   */
  related: z
    .object({
      blocks: z
        .array(z.object({ chip: IdSchema, id: IdSchema, name: z.string().min(1) }))
        .default([]),
    })
    .default({ blocks: [] }),
  status: ContentStatusSchema,
});

/** A plain-English explanation of a common mistake: content/logic/messages.json */
export const LogicMessageSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  body: z.string().min(1),
  citations: z.array(AnyCitationSchema).min(1),
});

export const LogicMessagesSchema = z.array(LogicMessageSchema);

export type LogicStarter = z.infer<typeof LogicStarterSchema>;
export type LogicMessage = z.infer<typeof LogicMessageSchema>;

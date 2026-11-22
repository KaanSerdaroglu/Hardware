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

/** The real block a lesson's module is compared with; see app/lib/logic/lessons/compare.ts. */
export const LessonKindSchema = z.enum(['timer0-count', 'timer0-pwm', 'spi-byte']);

/**
 * A build-the-peripheral lesson: content/logic/lessons/<id>/lesson.json, with skeleton.v (what
 * the learner starts from) and solution.v (tested to match the real block).
 */
export const LogicLessonSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  order: z.number().int(),
  kind: LessonKindSchema,
  /** The demo sketch whose chip block the module is compared with. */
  sketch: IdSchema,
  /** The chip block being rebuilt; the name is the block's own (checked). */
  block: z.object({ chip: IdSchema, id: IdSchema, name: z.string().min(1) }),
  summary: z.string().min(1).max(240),
  status: ContentStatusSchema,
  steps: z
    .array(
      z.object({
        id: IdSchema,
        title: z.string().min(1),
        body: z.string().min(1),
        citations: z.array(AnyCitationSchema).min(1),
      }),
    )
    .min(1),
  /** Instructions, opened one at a time; they cite nothing. */
  hints: z.array(z.string().min(1)).min(1).max(4),
});

export type LogicLesson = z.infer<typeof LogicLessonSchema>;
export type LessonKindName = z.infer<typeof LessonKindSchema>;

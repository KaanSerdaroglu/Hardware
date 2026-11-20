import { z } from 'zod';
import { IdSchema } from './common';

/** What a tour step does to the app before showing its text. */
export const TourActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('select-part'), part: IdSchema }),
  z.object({ type: z.literal('open-chip'), chip: IdSchema }),
  z.object({ type: z.literal('open-block'), block: IdSchema }),
  z.object({ type: z.literal('load-demo'), demo: IdSchema }),
  z.object({
    type: z.literal('run'),
    /** Stop after this many CPU cycles; omit to keep running. */
    cycles: z.number().int().positive().optional(),
  }),
  z.object({ type: z.literal('pause') }),
  z.object({ type: z.literal('watch-register'), register: IdSchema }),
]);

export const TourStepSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  /** Markdown shown in the tour panel. */
  body: z.string().min(1),
  actions: z.array(TourActionSchema).default([]),
});

export const TourSchema = z
  .object({
    id: IdSchema,
    title: z.string().min(1),
    lab: z.enum(['mcu', 'logic']),
    board: IdSchema.optional(),
    summary: z.string().min(1).max(240),
    steps: z.array(TourStepSchema).min(1),
  })
  .superRefine((tour, ctx) => {
    const seen = new Set<string>();
    tour.steps.forEach((s, i) => {
      if (seen.has(s.id))
        ctx.addIssue({
          code: 'custom',
          path: ['steps', i, 'id'],
          message: `duplicate step id "${s.id}"`,
        });
      seen.add(s.id);
    });
  });

export type Tour = z.infer<typeof TourSchema>;
export type TourStep = z.infer<typeof TourStepSchema>;
export type TourAction = z.infer<typeof TourActionSchema>;

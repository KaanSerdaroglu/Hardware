import { z } from 'zod';
import { AnyCitationSchema, ContentStatusSchema, IdSchema } from './common';

/** A pin as printed on its board: the Uno's D13 or A0, the Pico's GP25. */
const BoardPinLabel = z.string().regex(/^(D\d{1,2}|A[0-5]|GP\d{1,2})$/);

/**
 * What a tour step does to the app when it opens, in order: where to look, and what the
 * simulated chip should do first.
 */
export const TourActionSchema = z.discriminatedUnion('type', [
  /** Show the 3D board, with a part (group id) or a header pin ("IOH.6") selected. */
  z.object({
    type: z.literal('board'),
    part: IdSchema.optional(),
    pin: z
      .string()
      .regex(/^[A-Z][A-Z0-9]*\.\d+$/)
      .optional(),
    view: z.enum(['angled', 'top']).optional(),
  }),
  /** Show the chip explorer, with a block, register or pin (package number) selected. */
  z.object({
    type: z.literal('chip'),
    block: IdSchema.optional(),
    register: IdSchema.optional(),
    pin: z.number().int().positive().optional(),
    view: z.enum(['blocks', 'pinout']).optional(),
  }),
  /**
   * Load a demo, stopped at its first instruction (unless it is already running): the tour's own,
   * or `sketch`, for a tour that moves on to another demo. Later steps run that demo.
   */
  z.object({
    type: z.literal('load'),
    fresh: z.boolean().default(false),
    sketch: IdSchema.optional(),
  }),
  /** Run until the sketch reaches this line of its source. */
  z.object({ type: z.literal('run-to-line'), line: z.number().int().positive() }),
  /** Run until this interrupt flag is next raised (a vector name, e.g. "TIMER0_OVF"). */
  z.object({ type: z.literal('run-until'), event: z.string().regex(/^[A-Z0-9_a-z]+$/) }),
  /** Run for this much chip time, then pause. */
  z.object({ type: z.literal('run-for'), ms: z.number().positive() }),
  z.object({ type: z.literal('run') }),
  z.object({ type: z.literal('pause') }),
  /** Open a tab of the strip under the board; for the logic analyser, with these pins. */
  z.object({
    type: z.literal('tab'),
    tab: z.enum(['serial', 'code', 'events', 'analyser']),
    watch: z.array(BoardPinLabel).max(8).optional(),
  }),
]);

/** Something the learner does before Next unlocks. */
export const TourWaitSchema = z.object({
  kind: z.enum(['press', 'turn', 'send']),
  /** The part's pin, for press (a button) and turn (a potentiometer). */
  pin: BoardPinLabel.optional(),
  /** What to ask, e.g. "Press and hold the button." */
  prompt: z.string().min(1),
});

export const TourStepSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  /** Paragraphs ending in citation markers, like part cards. */
  body: z.string().min(1),
  citations: z.array(AnyCitationSchema).min(1),
  actions: z.array(TourActionSchema).default([]),
  wait: TourWaitSchema.optional(),
});

/** A guided tour: content/lessons/<id>.json */
export const TourSchema = z
  .object({
    id: IdSchema,
    title: z.string().min(1),
    lab: z.enum(['mcu', 'logic']),
    board: IdSchema.optional(),
    /** The demo sketch the tour walks through. */
    sketch: IdSchema.optional(),
    summary: z.string().min(1).max(240),
    order: z.number().int(),
    status: ContentStatusSchema,
    /** Cards that offer "Take the tour": part groups and chip blocks. */
    related: z
      .object({ parts: z.array(IdSchema).default([]), blocks: z.array(IdSchema).default([]) })
      .default({ parts: [], blocks: [] }),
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
      if (s.wait && s.wait.kind !== 'send' && !s.wait.pin)
        ctx.addIssue({
          code: 'custom',
          path: ['steps', i, 'wait'],
          message: `a "${s.wait.kind}" wait needs the part's pin`,
        });
    });
  });

export type Tour = z.infer<typeof TourSchema>;
export type TourStep = z.infer<typeof TourStepSchema>;
export type TourAction = z.infer<typeof TourActionSchema>;
export type TourWait = z.infer<typeof TourWaitSchema>;

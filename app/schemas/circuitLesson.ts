import { z } from 'zod';
import { AnyCitationSchema, ContentStatusSchema, IdSchema } from './common';
import { ELECTRICAL_PROFILES } from './circuitElectrical';

const Bound = { min: z.number().finite().optional(), max: z.number().finite().optional() };
const ComponentId = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/);

/**
 * A condition on the live circuit simulation. Evaluated in the lesson panel only: it describes
 * the exercise's goal, never a fault the model detected (those stay in the diagnostics panel).
 */
export const CircuitCheckSchema = z.discriminatedUnion('kind', [
  /** Signed current of a branch id (as in Branch currents), in amperes. */
  z.object({ kind: z.literal('current'), branch: z.string().min(1), ...Bound }).strict(),
  /** Voltage of the net holding this terminal ("component/terminal"), relative to GND. */
  z
    .object({
      kind: z.literal('voltage'),
      terminal: z.string().regex(/^[a-zA-Z][\w-]*\/[\w.+-]+$/),
      ...Bound,
    })
    .strict(),
  /** An active (or absent) simulation finding with this code. */
  z.object({ kind: z.literal('finding'), code: z.string().min(1), active: z.boolean() }).strict(),
  /** No active error-severity finding. */
  z.object({ kind: z.literal('no-errors') }).strict(),
  z.object({ kind: z.literal('running') }).strict(),
  z
    .object({
      kind: z.literal('npn'),
      component: ComponentId,
      state: z.enum(['Off', 'Saturated switch', 'Limited base drive']),
    })
    .strict(),
  /** The terminal's transcript contains this text. */
  z
    .object({ kind: z.literal('transcript'), component: ComponentId, contains: z.string().min(1) })
    .strict(),
  /** The latest ADC result (0–1023). */
  z.object({ kind: z.literal('adc'), ...Bound }).strict(),
  /** LED glow: average current over the last display frame, normalized to 20 mA (0–1). */
  z.object({ kind: z.literal('glow'), component: ComponentId, ...Bound }).strict(),
  /** A component's saved parameter. */
  z
    .object({
      kind: z.literal('parameter'),
      component: ComponentId,
      name: z.enum(['ohms', 'position', 'baud']),
      ...Bound,
    })
    .strict(),
  z.object({ kind: z.literal('pressed'), component: ComponentId }).strict(),
]);

export const CircuitLessonStepSchema = z
  .object({
    id: IdSchema,
    title: z.string().min(1),
    /** Paragraphs; [n] markers refer to `citations`. */
    body: z.string().min(1),
    citations: z.array(AnyCitationSchema).default([]),
    /** Model profiles whose cited sources back this step (content/circuit/electrical.json). */
    profiles: z.array(z.enum(ELECTRICAL_PROFILES)).default([]),
    /** Loads this example circuit when the step opens (replaces the draft; undo available). */
    load: z.string().min(1).optional(),
    /** Selects this component in the 3D view when the step opens. */
    select: ComponentId.optional(),
    /** All must hold (each is latched once met) before Next unlocks. */
    checks: z
      .array(
        z
          .object({
            /** What should be true, in the learner's words. */
            expect: z.string().min(1),
            /** What to try if it is not. */
            hint: z.string().min(1),
            check: CircuitCheckSchema,
          })
          .strict(),
      )
      .default([]),
  })
  .strict()
  .refine((s) => s.citations.length + s.profiles.length > 0, {
    message: 'every step cites a datasheet page or a cited model profile',
  });

/** A guided circuit lesson: content/circuit/lessons/<id>.json */
export const CircuitLessonSchema = z
  .object({
    id: IdSchema,
    title: z.string().min(1),
    summary: z.string().min(1).max(240),
    order: z.number().int(),
    status: ContentStatusSchema,
    steps: z.array(CircuitLessonStepSchema).min(2),
  })
  .strict()
  .superRefine((lesson, ctx) => {
    const seen = new Set<string>();
    lesson.steps.forEach((s, i) => {
      if (seen.has(s.id))
        ctx.addIssue({ code: 'custom', path: ['steps', i, 'id'], message: 'duplicate step id' });
      seen.add(s.id);
    });
    if (!lesson.steps[0]!.load)
      ctx.addIssue({
        code: 'custom',
        path: ['steps', 0, 'load'],
        message: 'the first step must load a circuit',
      });
  });

export type CircuitCheck = z.infer<typeof CircuitCheckSchema>;
export type CircuitLessonStep = z.infer<typeof CircuitLessonStepSchema>;
export type CircuitLesson = z.infer<typeof CircuitLessonSchema>;

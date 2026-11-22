import { z } from 'zod';
import { AnyCitationSchema, IdSchema } from './common';

/** An external part a demo needs, shown in the parts tray next to the board. */
export const SketchPartSchema = z.object({
  type: z.enum(['led', 'pushbutton', 'potentiometer']),
  /** Board pin it is wired to, as printed on the Uno: "D6", "D2", "A0". */
  pin: z.string().regex(/^(D\d{1,2}|A[0-5])$/),
  /** Short label for the tray, e.g. "LED on D6". */
  label: z.string().min(1),
});

/** Hand-written description of a demo sketch: content/sketches/<id>/meta.json */
export const SketchMetaSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  /** One or two sentences: what you will see when it runs. */
  summary: z.string().min(1).max(240),
  /** Order in the sketch picker. */
  order: z.number().int(),
  parts: z.array(SketchPartSchema),
  /** Board pins the logic analyser starts with, e.g. ["D13"]. */
  watch: z.array(z.string().regex(/^(D\d{1,2}|A[0-5])$/)).max(8),
  /** Pages behind the hardware the sketch uses. */
  citations: z.array(AnyCitationSchema).min(1),
});

/** Written by `npm run build:sketches`: what was compiled, with what, and the result's hash. */
export const SketchBuildSchema = z.object({
  id: IdSchema,
  /** Path under public/, e.g. "sketches/blink.hex". */
  hex: z.string().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  /** SHA-256 of the .ino source the .hex was built from. */
  sourceSha256: z.string().regex(/^[0-9a-f]{64}$/),
  /** Flash bytes used. */
  bytes: z.number().int().positive(),
  /** Line table of the sketch's .ino: [byte address, line], sorted by address. */
  lines: z.array(z.tuple([z.number().int().nonnegative(), z.number().int().positive()])),
});

export const SketchManifestSchema = z.object({
  fqbn: z.string().min(1),
  /** Extra compiler flags, e.g. "-Og -fno-lto" for line-by-line stepping. */
  flags: z.string(),
  arduinoCli: z.string().min(1),
  core: z.string().min(1),
  sketches: z.array(SketchBuildSchema),
});

export type SketchPart = z.infer<typeof SketchPartSchema>;
export type SketchMeta = z.infer<typeof SketchMetaSchema>;
export type SketchBuild = z.infer<typeof SketchBuildSchema>;
export type SketchManifest = z.infer<typeof SketchManifestSchema>;

/** A Raspberry Pi Pico demo: content/pico/sketches/<id>/meta.json. No outside parts yet. */
export const PicoSketchMetaSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  summary: z.string().min(1).max(240),
  order: z.number().int(),
  /** GPIO pins the logic analyser starts with, e.g. ["GP25"]. */
  watch: z.array(z.string().regex(/^GP([0-9]|1[0-9]|2[0-8])$/)).max(8),
  citations: z.array(AnyCitationSchema).min(1),
});

/** Written by `npm run build:pico-sketches`: the boot ROM and the demos, with their hashes. */
export const PicoSketchManifestSchema = z.object({
  board: z.literal('pico'),
  toolchain: z.string().min(1),
  sdk: z.string().min(1),
  flags: z.string(),
  bootrom: z.object({ file: z.string().min(1), sha256: z.string().regex(/^[0-9a-f]{64}$/) }),
  sketches: z.array(SketchBuildSchema),
});

export type PicoSketchMeta = z.infer<typeof PicoSketchMetaSchema>;
export type PicoSketchManifest = z.infer<typeof PicoSketchManifestSchema>;

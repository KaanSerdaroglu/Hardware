import { z } from 'zod';
import { IdSchema } from './common';
import { PartCategorySchema } from './part';

const num = z.number();
const Vec2 = z.tuple([num, num]);

/** A pad in the part's local frame (mm). */
export const PadSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('smd'),
    name: z.string(),
    x: num,
    y: num,
    w: num,
    h: num,
    rot: num,
    /** 0 = square corners, 100 = fully rounded */
    roundness: num,
  }),
  z.object({
    kind: z.literal('th'),
    name: z.string(),
    x: num,
    y: num,
    drill: num,
    diameter: num,
    shape: z.enum(['round', 'square', 'octagon', 'long', 'offset']),
    rot: num,
  }),
]);

export const BoardPartGeometrySchema = z.object({
  refdes: z.string(),
  value: z.string(),
  package: z.string(),
  /** Centre of the part in board coordinates (mm, origin at the board's lower-left corner). */
  x: num,
  y: num,
  /** Rotation in degrees, counter-clockwise, seen from the top. */
  rot: num,
  side: z.enum(['top', 'bottom']),
  /** Footprint outline in the part's local frame: [minX, minY, maxX, maxY]. */
  bounds: z.tuple([num, num, num, num]),
  pads: z.array(PadSchema),
});

export const SilkTextSchema = z.object({
  text: z.string(),
  x: num,
  y: num,
  size: num,
  rot: num,
});

/** Generated from the board's CAD file by tools/build-board.ts. Do not edit by hand. */
export const BoardGeometrySchema = z.object({
  id: IdSchema,
  source: z.object({ file: z.string(), license: z.string(), attribution: z.string() }),
  thickness: num,
  outline: z.array(Vec2).min(3),
  holes: z.array(z.object({ x: num, y: num, drill: num })),
  /** Copper traces as [x1, y1, x2, y2, width]. */
  traces: z.object({
    top: z.array(z.tuple([num, num, num, num, num])),
    bottom: z.array(z.tuple([num, num, num, num, num])),
  }),
  vias: z.array(z.tuple([num, num, num])),
  /** Silkscreen line work as [x1, y1, x2, y2, width]. */
  silkLines: z.array(z.tuple([num, num, num, num, num])),
  silkText: z.array(SilkTextSchema),
  parts: z.array(BoardPartGeometrySchema),
  /** Electrical connections: each net lists the pads it joins as "REFDES.PAD". */
  nets: z.array(z.object({ name: z.string(), pads: z.array(z.string()).min(2) })),
  /** Pin names from the schematic for the chips, keyed by refdes then pad. */
  pinNames: z.record(z.string(), z.record(z.string(), z.string())),
  /**
   * A 3D model made from the maker's own model (the Pico), drawn instead of the board drawn from
   * its outline: a glTF file under public/ with one node per part, named by refdes, plus "BOARD".
   * Parts with package "STEP" are drawn from it.
   */
  model: z
    .object({
      file: z.string().min(1),
      /** Colour of the board's solder mask. */
      soldermask: z.string().regex(/^#[0-9a-f]{6}$/),
    })
    .optional(),
});

/** Hand-written: how the board's parts are grouped and named. One group = one part card. */
export const BoardPartGroupSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  category: PartCategorySchema,
  refdes: z.array(z.string()).min(1),
  mpn: z.string().min(1).optional(),
  value: z.string().min(1).optional(),
});

export const BoardPartsSchema = z.object({
  board: IdSchema,
  name: z.string().min(1),
  groups: z.array(BoardPartGroupSchema).min(1),
  /**
   * Printed labels of each header's pins, in pad order (pad 1 first), as they appear on the
   * board's silkscreen. Headers listed here get individually clickable pins.
   */
  headers: z.record(z.string(), z.array(z.string().min(1))).default({}),
  /** On-board LEDs the simulation lights: refdes → the LED's name in a frame ("D2" → "LED"). */
  leds: z.record(z.string(), z.string().min(1)).optional(),
});

export type Pad = z.infer<typeof PadSchema>;
export type BoardPartGeometry = z.infer<typeof BoardPartGeometrySchema>;
export type BoardGeometry = z.infer<typeof BoardGeometrySchema>;
export type BoardPartGroup = z.infer<typeof BoardPartGroupSchema>;
export type BoardParts = z.infer<typeof BoardPartsSchema>;

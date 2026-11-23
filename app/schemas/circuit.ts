import { z } from 'zod';

const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/);
const coordinate = z.number().finite().min(-10000).max(10000);
const pose = z
  .object({
    x: coordinate,
    z: coordinate,
    rotation: z.number().finite().min(0).lt(360),
    parent: id.nullable(),
  })
  .strict();
const common = {
  id,
  label: z.string().trim().min(1).max(80),
  definitionVersion: z.literal(1),
  pose,
};
const empty = z.object({}).strict();
const resistance = z.number().finite().min(1).max(1e7);
export const CircuitComponentSchema = z.discriminatedUnion('kind', [
  z.object({ ...common, kind: z.literal('uno'), parameters: empty }).strict(),
  z.object({ ...common, kind: z.literal('breadboard'), parameters: empty }).strict(),
  z
    .object({
      ...common,
      kind: z.literal('resistor'),
      parameters: z.object({ ohms: resistance }).strict(),
    })
    .strict(),
  z
    .object({
      ...common,
      kind: z.literal('led'),
      parameters: z.object({ color: z.enum(['red', 'green', 'blue']) }).strict(),
    })
    .strict(),
  z.object({ ...common, kind: z.literal('pushbutton'), parameters: empty }).strict(),
  z
    .object({
      ...common,
      kind: z.literal('potentiometer'),
      parameters: z
        .object({ ohms: resistance, position: z.number().finite().min(0).max(1) })
        .strict(),
    })
    .strict(),
  z.object({ ...common, kind: z.literal('diode'), parameters: empty }).strict(),
  z.object({ ...common, kind: z.literal('npn'), parameters: empty }).strict(),
  z
    .object({
      ...common,
      kind: z.literal('uart'),
      parameters: z
        .object({
          baud: z.union([
            z.literal(9600),
            z.literal(19200),
            z.literal(38400),
            z.literal(57600),
            z.literal(115200),
          ]),
        })
        .strict(),
    })
    .strict(),
  z.object({ ...common, kind: z.literal('junction'), parameters: empty }).strict(),
]);
export const TerminalRefSchema = z
  .object({ component: id, terminal: z.string().min(1).max(48) })
  .strict();
export const CircuitProgramSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('none') }).strict(),
  z
    .object({
      kind: z.literal('bundled'),
      id: z.string().min(1).max(80),
      sha256: z.string().regex(/^[a-f0-9]{64}$/),
    })
    .strict(),
  z
    .object({
      kind: z.literal('hex'),
      name: z.string().min(1).max(120),
      hex: z.string().min(1).max(150000),
      source: z.string().max(100000).optional(),
    })
    .strict(),
]);
export const CircuitProjectSchema = z
  .object({
    format: z.literal('hardware-explorer-circuit'),
    schemaVersion: z.literal(1),
    id,
    name: z.string().trim().min(1).max(100),
    components: z.array(CircuitComponentSchema).min(1).max(64),
    wires: z
      .array(
        z
          .object({
            id,
            from: TerminalRefSchema,
            to: TerminalRefSchema,
            color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
            bends: z.array(z.object({ x: coordinate, z: coordinate }).strict()).max(32),
          })
          .strict(),
      )
      .max(512),
    insertions: z
      .array(z.object({ id, lead: TerminalRefSchema, hole: TerminalRefSchema }).strict())
      .max(512),
    program: CircuitProgramSchema,
  })
  .strict();

export type CircuitComponent = z.infer<typeof CircuitComponentSchema>;
export type ComponentKind = CircuitComponent['kind'];
export type TerminalRef = z.infer<typeof TerminalRefSchema>;
export type CircuitProgram = z.infer<typeof CircuitProgramSchema>;
export type CircuitProject = z.infer<typeof CircuitProjectSchema>;

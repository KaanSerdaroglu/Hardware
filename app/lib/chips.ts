import type { z } from 'zod';
import type { ChipModelSchema } from '../schemas';
import type { BoardModel, HeaderPin } from './board';
import { getPartCard } from './partCards';

// Chip models are bundled at build time. `npm run check:content` validates them, so the browser
// skips schema parsing. The raw JSON may leave out defaults (a field's `width` is 1 when absent).
type RawChip = z.input<typeof ChipModelSchema>;
export type Chip = RawChip;
export type ChipBlock = RawChip['blocks'][number];
export type ChipRegister = RawChip['registers'][number];
export type ChipField = ChipRegister['bits'][number];
export type ChipPin = RawChip['pins'][number];

const files = import.meta.glob('../../content/chips/*.json', {
  import: 'default',
  eager: true,
}) as Record<string, RawChip>;

const chips = new Map(Object.values(files).map((c) => [c.id, c]));

export function getChip(id: string): Chip | undefined {
  return chips.get(id);
}

/** Lookups used by the chip explorer. */
export type ChipIndex = {
  chip: Chip;
  blockById: Map<string, ChipBlock>;
  registerById: Map<string, ChipRegister>;
  /** Package pin number → pin. Numbers are unique; names are not (GND appears twice). */
  pinByNumber: Map<number, ChipPin>;
  /** Pin name → the blocks that use it. */
  blocksByPin: Map<string, ChipBlock[]>;
};

export function indexChip(chip: Chip): ChipIndex {
  const blocksByPin = new Map<string, ChipBlock[]>();
  for (const b of chip.blocks)
    for (const p of b.pins) blocksByPin.set(p, [...(blocksByPin.get(p) ?? []), b]);
  return {
    chip,
    blockById: new Map(chip.blocks.map((b) => [b.id, b])),
    registerById: new Map(chip.registers.map((r) => [r.id, r])),
    pinByNumber: new Map(chip.pins.map((p) => [p.number, p])),
    blocksByPin,
  };
}

export const fieldWidth = (f: ChipField) => f.width ?? 1;

/** A field's bit range as the datasheet writes it: "7" or "15:8". */
export function bitRange(f: ChipField): string {
  const w = fieldWidth(f);
  return w === 1 ? String(f.bit) : `${f.bit + w - 1}:${f.bit}`;
}

/** Fields from the highest bit down, the order the datasheet draws them. */
export const fieldsHighToLow = (reg: ChipRegister) => [...reg.bits].sort((a, b) => b.bit - a.bit);

/** One cell of the bit strip: a field, or the part of it that falls in this row. */
export type BitCell = {
  field: ChipField;
  span: number;
  hi: number;
  /** False when the field started in an earlier row. */
  first: boolean;
};

/**
 * Lays a register's fields out as rows of `perRow` bits, highest bit first, splitting a field
 * that crosses a row boundary so each row shows its part of it.
 */
export function bitRows(reg: ChipRegister, perRow = 8): { hi: number; cells: BitCell[] }[] {
  const rows: { hi: number; cells: BitCell[] }[] = [];
  for (let hi = reg.size - 1; hi >= 0; hi -= perRow) {
    const lo = hi - perRow + 1;
    const cells: BitCell[] = [];
    for (const f of fieldsHighToLow(reg)) {
      const top = Math.min(f.bit + fieldWidth(f) - 1, hi);
      const bottom = Math.max(f.bit, lo);
      if (top >= bottom)
        cells.push({
          field: f,
          span: top - bottom + 1,
          hi: top,
          first: top === f.bit + fieldWidth(f) - 1,
        });
    }
    rows.push({ hi, cells });
  }
  return rows;
}

const ACCESS: Record<ChipField['access'], string> = {
  R: 'read only',
  W: 'write only',
  RW: 'read and write',
};
export const accessLabel = (f: ChipField) => ACCESS[f.access];

/**
 * Addresses as the datasheet prints them. Registers in the first 64 I/O locations (data
 * addresses 0x20 to 0x5F) also have an I/O address, 0x20 lower, used by IN and OUT.
 */
export function addressesOf(reg: ChipRegister): { data: string; io?: string } {
  const data = parseInt(reg.address, 16);
  const hex = (n: number) => `0x${n.toString(16).toUpperCase().padStart(2, '0')}`;
  return {
    data: hex(data),
    io: data >= 0x20 && data <= 0x5f ? hex(data - 0x20) : undefined,
  };
}

/** The part on the board that carries a chip, e.g. the ATmega328P group with refdes ZU4. */
export function chipPart(board: BoardModel, chipId: string) {
  for (const g of board.parts.groups) {
    if (getPartCard(board.parts.board, g.id)?.chip === chipId)
      return { group: g, refdes: g.refdes[0]!, card: getPartCard(board.parts.board, g.id)! };
  }
  return undefined;
}

/** Nets that reach every part of the board; their header pins are summarised, not listed. */
const SUPPLY_NETS = new Set(['GND', '+5V', '5V', 'VCC']);

/**
 * Header pins wired to a chip pin, from the board's copper (Arduino's CAD file). Supply pins
 * reach many headers, so for those only `supply: true` is returned.
 */
export function headerPinsForChipPin(
  board: BoardModel,
  refdes: string,
  pinNumber: number,
): { net?: string; pins: HeaderPin[]; supply: boolean } {
  const net = board.netByPad.get(`${refdes}.${pinNumber}`);
  if (!net) return { pins: [], supply: false };
  if (SUPPLY_NETS.has(net.name)) return { net: net.name, pins: [], supply: true };
  const pins = net.pads.flatMap((p) => {
    const pin = board.pinById.get(p);
    return pin ? [pin] : [];
  });
  return { net: net.name, pins, supply: false };
}

/** The question the "Ask about this block" link puts into Ask. */
export const askAboutBlock = (chip: Chip, block: ChipBlock) =>
  `What does the ${block.name} in the ${chip.name} do?`;

/**
 * Arduino's name for each chip pin ("D13", "A0", or "RESET"), from the header it reaches on the
 * board. Programming headers are skipped; a pin whose label just repeats its name gets none.
 */
export function arduinoLabels(board: BoardModel, refdes: string, chip: Chip): Map<number, string> {
  const out = new Map<number, string>();
  const skip = new Set(['ICSP', 'ICSP1', 'JP2']);
  for (const pin of chip.pins) {
    const { pins } = headerPinsForChipPin(board, refdes, pin.number);
    const labels = pins.filter((h) => !skip.has(h.refdes)).map((h) => h.label);
    const label = labels.find((l) => /^[DA]\d+$/.test(l)) ?? labels[0];
    if (label && label !== pin.name) out.set(pin.number, label);
  }
  return out;
}

/** A field's reset value as shown: undefined bits ("x") as a dash. */
export const resetText = (f: ChipField) => f.reset.replace(/x/g, '–');

/** The register's value after reset in hex, or undefined when some bits are undefined or vary. */
export function resetHex(reg: ChipRegister): string | undefined {
  const bits = new Array<string>(reg.size).fill('0');
  for (const f of reg.bits) {
    const w = fieldWidth(f);
    for (let i = 0; i < w; i++) bits[f.bit + w - 1 - i] = f.reset[i] ?? '?';
  }
  if (bits.some((b) => b !== '0' && b !== '1')) return undefined;
  const value = parseInt([...bits].reverse().join(''), 2);
  return `0x${value
    .toString(16)
    .toUpperCase()
    .padStart(reg.size / 4, '0')}`;
}

/** How much detail the chip explorer shows. */
export type ReadingLevel = 'basics' | 'depth';
const LEVEL_KEY = 'hardware-explorer:reading-level';

/** The viewer's last choice, kept in this browser only; Basics when there is none. */
export function loadReadingLevel(): ReadingLevel {
  try {
    return localStorage.getItem(LEVEL_KEY) === 'depth' ? 'depth' : 'basics';
  } catch {
    return 'basics';
  }
}

export function saveReadingLevel(level: ReadingLevel) {
  try {
    localStorage.setItem(LEVEL_KEY, level);
  } catch {
    // Private windows can refuse storage; the choice then lasts for this visit only.
  }
}

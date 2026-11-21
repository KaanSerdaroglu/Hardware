import geometryJson from '../../content/boards/arduino-uno/board.json';
import partsJson from '../../content/boards/arduino-uno/parts.json';
import type { BoardGeometry, BoardPartGeometry, BoardPartGroup, BoardParts } from '../schemas';

/**
 * The Arduino Uno: geometry generated from Arduino's CAD file plus the hand-written grouping.
 * Both files are validated by `npm run check:content`, so they are trusted here.
 */
export const unoGeometry = geometryJson as unknown as BoardGeometry;
export const unoParts = partsJson as unknown as BoardParts;

export type PartCategoryGroup = {
  id: string;
  label: string;
  categories: BoardPartGroup['category'][];
};

/** Order and wording of the sections in the parts list. */
export const CATEGORY_SECTIONS: PartCategoryGroup[] = [
  { id: 'chips', label: 'Chips', categories: ['microcontroller', 'usb-interface', 'analog'] },
  { id: 'power', label: 'Power', categories: ['power'] },
  { id: 'clock', label: 'Clock', categories: ['clock'] },
  { id: 'connectors', label: 'Connectors and headers', categories: ['connector'] },
  { id: 'indicators', label: 'LEDs and button', categories: ['indicator', 'mechanical'] },
  { id: 'protection', label: 'Protection', categories: ['protection'] },
  { id: 'passive', label: 'Resistors, capacitors and inductors', categories: ['passive'] },
  { id: 'other', label: 'Other', categories: ['other'] },
];

export const CATEGORY_LABEL: Record<BoardPartGroup['category'], string> = {
  microcontroller: 'Microcontroller',
  'usb-interface': 'USB interface',
  analog: 'Analog',
  power: 'Power',
  clock: 'Clock',
  connector: 'Connector',
  indicator: 'Indicator',
  mechanical: 'Control',
  protection: 'Protection',
  passive: 'Passive component',
  other: 'Other',
};

/** One individually selectable pin of a header. Its id is "REFDES.PAD", e.g. "IOH.6". */
export type HeaderPin = {
  id: string;
  refdes: string;
  pad: string;
  /** Label printed on the board, e.g. "D13". */
  label: string;
  /** Net name in Arduino's design, e.g. "SCK". */
  net?: string;
};

/** Another pad on the same net as a pin. */
export type PinConnection = {
  refdes: string;
  pad: string;
  group?: BoardPartGroup;
  /** Schematic pin name for chips, e.g. "(SCK)PB5". */
  chipPin?: string;
  /** Printed label when the pad belongs to another header, e.g. "SCK" on the ICSP header. */
  headerLabel?: string;
};

export type BoardModel = {
  geometry: BoardGeometry;
  parts: BoardParts;
  /** refdes → geometry */
  partByRefdes: Map<string, BoardPartGeometry>;
  /** refdes → part group */
  groupByRefdes: Map<string, BoardPartGroup>;
  /** group id → part group */
  groupById: Map<string, BoardPartGroup>;
  /** header refdes → its pins in pad order */
  pinsByRefdes: Map<string, HeaderPin[]>;
  /** "REFDES.PAD" → header pin */
  pinById: Map<string, HeaderPin>;
  /** "REFDES.PAD" → the net it belongs to */
  netByPad: Map<string, { name: string; pads: string[] }>;
  /** Centre of the board outline, used to put the board at the origin in 3D. */
  center: [number, number];
  size: [number, number];
};

export function buildBoardModel(geometry: BoardGeometry, parts: BoardParts): BoardModel {
  const xs = geometry.outline.map((p) => p[0]);
  const ys = geometry.outline.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const groupByRefdes = new Map<string, BoardPartGroup>();
  for (const g of parts.groups) for (const r of g.refdes) groupByRefdes.set(r, g);
  const netByPad = new Map<string, { name: string; pads: string[] }>();
  for (const net of geometry.nets) for (const pad of net.pads) netByPad.set(pad, net);
  const pinsByRefdes = new Map<string, HeaderPin[]>();
  const pinById = new Map<string, HeaderPin>();
  for (const [refdes, labels] of Object.entries(parts.headers ?? {})) {
    const pins = labels.map((label, i) => {
      const pad = String(i + 1);
      const id = `${refdes}.${pad}`;
      const pin: HeaderPin = { id, refdes, pad, label, net: netByPad.get(id)?.name };
      pinById.set(id, pin);
      return pin;
    });
    pinsByRefdes.set(refdes, pins);
  }
  return {
    geometry,
    parts,
    partByRefdes: new Map(geometry.parts.map((p) => [p.refdes, p])),
    groupByRefdes,
    groupById: new Map(parts.groups.map((g) => [g.id, g])),
    pinsByRefdes,
    pinById,
    netByPad,
    center: [(minX + maxX) / 2, (minY + maxY) / 2],
    size: [maxX - minX, maxY - minY],
  };
}

export const unoBoard = buildBoardModel(unoGeometry, unoParts);

/** Short label for a group's reference designators: "U3", "TX, RX" or "C1 +6". */
export function refdesLabel(refdes: string[]): string {
  if (refdes.length <= 2) return refdes.join(', ');
  return `${refdes[0]} +${refdes.length - 1}`;
}

/** Nets joining more pads than this are supply rails (5V, GND); they are summarised, not listed. */
export const RAIL_THRESHOLD = 8;

/** Everything else a pin is wired to, according to the board's copper. */
export function connectionsOf(board: BoardModel, pin: HeaderPin): PinConnection[] {
  const net = board.netByPad.get(pin.id);
  if (!net) return [];
  return net.pads
    .filter((p) => p !== pin.id)
    .map((p) => {
      const [refdes = '', pad = ''] = p.split('.');
      return {
        refdes,
        pad,
        group: board.groupByRefdes.get(refdes),
        chipPin: board.geometry.pinNames[refdes]?.[pad],
        headerLabel: board.pinById.get(p)?.label,
      };
    });
}

/**
 * Short name for a chip pin from the schematic's label: "(SCK)PB5" → "PB5",
 * "RESET(PC1/DW)" → "RESET", "XTAL1" → "XTAL1".
 */
export function chipPinShortName(raw: string): string {
  if (!raw.startsWith('(')) return raw.split('(')[0] || raw;
  const ports = raw.match(/P[A-H]\d/g);
  return ports?.[ports.length - 1] ?? raw.replace(/[()]/g, '');
}

import { useLocation } from 'react-router';
import { unoBoard, type BoardModel } from './board';
import { picoBoard, picoHeaderPinsOf, picoLabelOf } from './pico/board';
import { picoSketches } from './pico/sketches';
import { arduinoLabelOf, chipPinOf, headerPinsOf } from './sim/unoPins';
import { demoStart, sketches, type Sketch } from './sketches';

/**
 * One microcontroller lab: the board, its chip, its demos and how the simulated chip's pins meet
 * the board. The page, the simulator strip and the 3D board read the lab of the current route, so
 * the same components serve the Arduino Uno (/mcu) and the Raspberry Pi Pico (/pico).
 */
export interface Lab {
  id: 'uno' | 'pico';
  /** The lab's route, "/mcu" or "/pico". */
  base: '/mcu' | '/pico';
  /** The board's name, e.g. "Arduino Uno". */
  name: string;
  board: BoardModel;
  chipId: string;
  sketches: Sketch[];
  sketchById: Map<string, Sketch>;
  /** The pins a demo's logic analyser starts with, and its analog parts' voltages. */
  demoStart(sketch: Sketch): { watched: string[]; analog: [number, number][] };
  /** Chip pin ("PB5", "GPIO25") → the header pins it reaches ("IOH.6", "J0.…"). */
  headerPinsOf: Map<string, string[]>;
  /** Chip pin → the board's label for it ("D13", "GP25"). */
  labelOf: Map<string, string>;
  /** The board's label → chip pin ("D13" → "PB5", "GP25" → "GPIO25"). */
  chipPinOfLabel: Map<string, string>;
  /** Learners can edit and compile sketches in the browser. */
  canCompile: boolean;
  /** File types the run bar's "your own program" accepts. */
  fileAccept: string;
  /** The simulator traces interrupt events ("pause on", the Events tab). */
  hasEvents: boolean;
  /** The serial monitor's speed: what the demos use. */
  baud: number;
}

export const UNO_LAB: Lab = {
  id: 'uno',
  base: '/mcu',
  name: 'Arduino Uno',
  board: unoBoard,
  chipId: 'atmega328p',
  sketches,
  sketchById: new Map(sketches.map((s) => [s.id, s])),
  demoStart,
  headerPinsOf,
  labelOf: arduinoLabelOf,
  chipPinOfLabel: chipPinOf,
  canCompile: true,
  fileAccept: '.hex,text/plain',
  hasEvents: true,
  baud: 9600,
};

const picoLabels = new Map([...picoLabelOf].map(([chip, label]) => [label, chip]));

export const PICO_LAB: Lab = {
  id: 'pico',
  base: '/pico',
  name: 'Raspberry Pi Pico',
  board: picoBoard,
  chipId: 'rp2040',
  sketches: picoSketches,
  sketchById: new Map(picoSketches.map((s) => [s.id, s])),
  demoStart: (sketch) => ({
    watched: sketch.watch.flatMap((label) => {
      const pin = picoLabels.get(label);
      return pin ? [pin] : [];
    }),
    analog: [],
  }),
  headerPinsOf: picoHeaderPinsOf,
  labelOf: picoLabelOf,
  chipPinOfLabel: picoLabels,
  canCompile: false,
  fileAccept: '.hex,text/plain',
  hasEvents: false,
  baud: 115200,
};

export const LABS = [UNO_LAB, PICO_LAB] as const;

export const labFor = (pathname: string): Lab =>
  pathname.startsWith('/pico') ? PICO_LAB : UNO_LAB;

/** The lab of the current route. */
export function useLab(): Lab {
  return labFor(useLocation().pathname);
}

/** The lab of a board id ("raspberry-pi-pico"), the Uno's when absent. */
export const labOfBoard = (board?: string): Lab =>
  board === PICO_LAB.board.parts.board ? PICO_LAB : UNO_LAB;

/** Where a tour starts: its board's lab, at step 1. */
export const tourHref = (tour: { id: string; board?: string }) =>
  `${labOfBoard(tour.board).base}?tour=${tour.id}&step=1`;

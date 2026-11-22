import geometryJson from '../../../content/boards/raspberry-pi-pico/board.json';
import partsJson from '../../../content/boards/raspberry-pi-pico/parts.json';
import type { BoardGeometry, BoardParts } from '../../schemas';
import { buildBoardModel } from '../board';

/**
 * The Raspberry Pi Pico: geometry from Raspberry Pi's 3D model and schematic
 * (tools/build-pico-board.ts) plus the hand-written grouping, both checked by check:content.
 */
export const picoBoard = buildBoardModel(
  geometryJson as unknown as BoardGeometry,
  partsJson as unknown as BoardParts,
);

/** "GPIO25" → ["J0.x"] and "GPIO25" → "GP25": the chip's pins as the board labels them. */
export const picoHeaderPinsOf = new Map<string, string[]>();
export const picoLabelOf = new Map<string, string>();
for (const pin of picoBoard.pinsByRefdes.get('J0') ?? []) {
  const m = /^GP(\d+)$/.exec(pin.label);
  if (!m) continue;
  picoHeaderPinsOf.set(`GPIO${m[1]}`, [pin.id]);
  picoLabelOf.set(`GPIO${m[1]}`, pin.label);
}

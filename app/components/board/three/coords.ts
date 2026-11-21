import type { BoardModel } from '../../../lib/board';

/**
 * Board CAD coordinates are millimetres with y pointing "up the board".
 * In the 3D scene the board lies flat: x stays x, board y becomes -z, and +y is up.
 * The board's top surface sits at y = 0.
 */
export function toScene(board: BoardModel, x: number, y: number): [number, number] {
  return [x - board.center[0], -(y - board.center[1])];
}

/** Rotate and translate a point from a part's local frame into board coordinates. */
export function localToBoard(
  part: { x: number; y: number; rot: number },
  lx: number,
  ly: number,
): [number, number] {
  const a = (part.rot * Math.PI) / 180;
  return [
    part.x + lx * Math.cos(a) - ly * Math.sin(a),
    part.y + lx * Math.sin(a) + ly * Math.cos(a),
  ];
}

export const DEG = Math.PI / 180;

import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseHex } from '../../app/lib/sim/hex';
import { CLOCK_HZ, Uno } from '../../app/lib/sim/uno';
import { FLASH_BASE, FLASH_BYTES, Pico, PICO_CLOCK_HZ } from '../../app/lib/pico/pico';
import {
  TourSchema,
  type PicoSketchManifest,
  type SketchManifest,
  type Tour,
} from '../../app/schemas';

const root = resolve(__dirname, '../..');
const manifest = JSON.parse(
  readFileSync(resolve(root, 'content/sketches/manifest.json'), 'utf8'),
) as SketchManifest;
const picoManifest = JSON.parse(
  readFileSync(resolve(root, 'content/pico/sketches/manifest.json'), 'utf8'),
) as PicoSketchManifest;
const bootrom = new Uint8Array(readFileSync(resolve(root, 'public/sketches/pico/bootrom.bin')));
const tours: Tour[] = readdirSync(resolve(root, 'content/lessons'))
  .filter((f) => f.endsWith('.json'))
  .map((f) =>
    TourSchema.parse(JSON.parse(readFileSync(resolve(root, 'content/lessons', f), 'utf8'))),
  );

type Board = Uno | Pico;

/** Runs until the board trips on its armed stop, failing after `limitMs` of chip time. */
function runUntilTrip(board: Board, hz: number, limitMs: number) {
  const end = board.timeMs + limitMs;
  while (board.timeMs < end) {
    const tripped = board.run(hz / 100);
    if (tripped) return tripped;
  }
  return null;
}

describe('every tour step can do what it asks of the chip', () => {
  it.each(tours.map((t) => [t.id, t] as const))('%s', (_, tour) => {
    const pico = tour.board === 'raspberry-pi-pico';
    const hz = pico ? PICO_CLOCK_HZ : CLOCK_HZ;
    let board: Board | null = null;
    for (const step of tour.steps) {
      for (const a of step.actions) {
        const at = `${tour.id} step "${step.id}"`;
        if (a.type === 'load' && (a.fresh || !board)) {
          const id = a.sketch ?? tour.sketch;
          if (pico) {
            const build = picoManifest.sketches.find((x) => x.id === id)!;
            const hex = readFileSync(resolve(root, 'public', build.hex), 'utf8');
            board = new Pico(parseHex(hex, FLASH_BYTES, FLASH_BASE), bootrom);
            board.setLines(build.lines);
          } else {
            const build = manifest.sketches.find((x) => x.id === id)!;
            board = new Uno(parseHex(readFileSync(resolve(root, 'public', build.hex), 'utf8')));
            board.setLines(build.lines);
            board.setAnalog(0, 2.5);
          }
        }
        if (!board) continue;
        if (a.type === 'run-to-line') {
          board.armRunTo(a.line);
          expect(runUntilTrip(board, hz, 5000), at).toBe(`line:${a.line}`);
        }
        if (a.type === 'run-until') {
          board.setPauseOn([a.event]);
          expect(runUntilTrip(board, hz, 5000), at).toBe(a.event);
          board.setPauseOn([]);
        }
        if (a.type === 'run-for') board.run((hz / 1000) * a.ms);
      }
    }
  });

  it('has the four release 1 tours and the Pico tour', () => {
    expect(tours.map((t) => t.id).sort()).toEqual([
      'blink',
      'fade',
      'hello-serial',
      'pico-blink-to-pio',
      'read-a-sensor',
    ]);
  });
});

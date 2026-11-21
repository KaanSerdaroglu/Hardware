import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseHex } from '../../app/lib/sim/hex';
import { CLOCK_HZ, Uno } from '../../app/lib/sim/uno';
import { TourSchema, type SketchManifest, type Tour } from '../../app/schemas';

const root = resolve(__dirname, '../..');
const manifest = JSON.parse(
  readFileSync(resolve(root, 'content/sketches/manifest.json'), 'utf8'),
) as SketchManifest;
const tours: Tour[] = readdirSync(resolve(root, 'content/lessons'))
  .filter((f) => f.endsWith('.json'))
  .map((f) =>
    TourSchema.parse(JSON.parse(readFileSync(resolve(root, 'content/lessons', f), 'utf8'))),
  );

/** Runs until the Uno trips on its armed stop, failing after `limitMs` of chip time. */
function runUntilTrip(uno: Uno, limitMs: number) {
  const end = uno.timeMs + limitMs;
  while (uno.timeMs < end) {
    const tripped = uno.run(CLOCK_HZ / 100);
    if (tripped) return tripped;
  }
  return null;
}

describe('every tour step can do what it asks of the chip', () => {
  it.each(tours.map((t) => [t.id, t] as const))('%s', (_, tour) => {
    let uno: Uno | null = null;
    const build = manifest.sketches.find((s) => s.id === tour.sketch)!;
    for (const step of tour.steps) {
      for (const a of step.actions) {
        const at = `${tour.id} step "${step.id}"`;
        if (a.type === 'load' && (a.fresh || !uno)) {
          uno = new Uno(parseHex(readFileSync(resolve(root, 'public', build.hex), 'utf8')));
          uno.setLines(build.lines);
          uno.setAnalog(0, 2.5);
        }
        if (!uno) continue;
        if (a.type === 'run-to-line') {
          uno.armRunTo(a.line);
          expect(runUntilTrip(uno, 5000), at).toBe(`line:${a.line}`);
        }
        if (a.type === 'run-until') {
          uno.setPauseOn([a.event]);
          expect(runUntilTrip(uno, 5000), at).toBe(a.event);
          uno.setPauseOn([]);
        }
        if (a.type === 'run-for') uno.run((CLOCK_HZ / 1000) * a.ms);
      }
    }
  });

  it('has the four release 1 tours', () => {
    expect(tours.map((t) => t.id).sort()).toEqual([
      'blink',
      'fade',
      'hello-serial',
      'read-a-sensor',
    ]);
  });
});

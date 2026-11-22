import type { SketchManifest, SketchMeta } from '../schemas';
import { analogChannel, chipPinOf } from './sim/unoPins';

// Bundled at build time and validated by `npm run check:content`, like the other content.
const metas = import.meta.glob('../../content/sketches/*/meta.json', {
  import: 'default',
  eager: true,
}) as Record<string, SketchMeta>;
const sources = import.meta.glob('../../content/sketches/*/*.ino', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const manifests = import.meta.glob('../../content/sketches/manifest.json', {
  import: 'default',
  eager: true,
}) as Record<string, SketchManifest>;
const manifest = Object.values(manifests)[0];

export type Sketch = SketchMeta & {
  source: string;
  /** URL of the compiled program, or undefined until `npm run build:sketches` has run. */
  hexUrl: string | undefined;
  /** Line table from the build: [byte address, line]. */
  lines: [number, number][];
};

const folder = (path: string) => path.split('/').at(-2)!;

export const sketches: Sketch[] = Object.entries(metas)
  .map(([path, meta]) => {
    const id = folder(path);
    const source = Object.entries(sources).find(([p]) => folder(p) === id)?.[1] ?? '';
    const build = manifest?.sketches.find((s) => s.id === meta.id);
    return {
      ...meta,
      source,
      hexUrl: build ? `${import.meta.env.BASE_URL}${build.hex}` : undefined,
      lines: build?.lines ?? [],
    };
  })
  .sort((a, b) => a.order - b.order);

export const sketchById = new Map(sketches.map((s) => [s.id, s]));

/**
 * How a demo starts: the chip pins its logic analyser watches, and its analog parts' voltages
 * (a potentiometer starts in the middle of its range, 2.5 V).
 */
export function demoStart(sketch: Sketch): { watched: string[]; analog: [number, number][] } {
  return {
    watched: sketch.watch.flatMap((label) => {
      const pin = chipPinOf.get(label);
      return pin ? [pin] : [];
    }),
    analog: sketch.parts.flatMap((part) => {
      const ch = part.type === 'potentiometer' ? analogChannel(part.pin) : undefined;
      return ch === undefined ? [] : [[ch, 2.5] as [number, number]];
    }),
  };
}

/** The demo whose parts are wired to the board: the loaded demo, or the one a sketch started from. */
export function wiredDemo(
  source:
    | { kind: 'demo'; id: string }
    | { kind: 'file' }
    | { kind: 'sketch'; basedOn: string | null }
    | null,
  byId: Map<string, Sketch> = sketchById,
): Sketch | undefined {
  if (source?.kind === 'demo') return byId.get(source.id);
  if (source?.kind === 'sketch' && source.basedOn) return byId.get(source.basedOn);
  return undefined;
}

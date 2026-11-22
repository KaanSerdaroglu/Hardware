import type { PicoSketchManifest, PicoSketchMeta } from '../../schemas';
import type { Sketch } from '../sketches';

// Bundled at build time and validated by `npm run check:content`, like the Uno's demos.
const metas = import.meta.glob('../../../content/pico/sketches/*/meta.json', {
  import: 'default',
  eager: true,
}) as Record<string, PicoSketchMeta>;
const sources = import.meta.glob('../../../content/pico/sketches/*/*.c', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const manifests = import.meta.glob('../../../content/pico/sketches/manifest.json', {
  import: 'default',
  eager: true,
}) as Record<string, PicoSketchManifest>;
export const picoManifest = Object.values(manifests)[0];

const folder = (path: string) => path.split('/').at(-2)!;

/** The Pico's demos, in the same shape as the Uno's (they need no outside parts yet). */
export const picoSketches: Sketch[] = Object.entries(metas)
  .map(([path, meta]) => {
    const id = folder(path);
    const source = Object.entries(sources).find(([p]) => folder(p) === id)?.[1] ?? '';
    const build = picoManifest?.sketches.find((s) => s.id === meta.id);
    return {
      ...meta,
      parts: [],
      source,
      hexUrl: build ? `${import.meta.env.BASE_URL}${build.hex}` : undefined,
      lines: build?.lines ?? [],
    };
  })
  .sort((a, b) => a.order - b.order);

export const picoSketchById = new Map(picoSketches.map((s) => [s.id, s]));

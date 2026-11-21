import type { SketchManifest, SketchMeta } from '../schemas';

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

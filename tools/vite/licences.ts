import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import type { Plugin } from 'vite';

/** One package that ships in the built app. */
export interface ShippedPackage {
  name: string;
  version: string;
  license: string;
  repository?: string;
  /** The package's LICENSE / COPYING / NOTICE files, as they are. */
  texts: { file: string; text: string }[];
}

const NOTICE_FILE = /^(licen[cs]e|copying|notice)(\.|-|$)/i;

/** The package directory a bundled module comes from, or undefined for the app's own code. */
function packageDir(id: string): string | undefined {
  const path = id.replace(/^\0/, '').split('?')[0]!;
  const at = path.lastIndexOf(`node_modules${sep}`);
  if (at < 0) return undefined;
  const rest = path.slice(at + `node_modules${sep}`.length).split(sep);
  const name = rest[0]!.startsWith('@') ? `${rest[0]}${sep}${rest[1]}` : rest[0]!;
  return join(path.slice(0, at), 'node_modules', name);
}

function describe(dir: string): ShippedPackage | undefined {
  const file = join(dir, 'package.json');
  if (!existsSync(file)) return undefined;
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as {
    name: string;
    version: string;
    license?: string | { type: string };
    /** The old form, still used by a few packages. */
    licenses?: { type: string }[];
    repository?: string | { url: string };
  };
  const texts = readdirSync(dir)
    .filter((f) => NOTICE_FILE.test(f))
    .sort()
    .map((f) => ({ file: f, text: readFileSync(join(dir, f), 'utf8').trim() }));
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  return {
    name: pkg.name,
    version: pkg.version,
    license:
      typeof pkg.license === 'string'
        ? pkg.license
        : (pkg.license?.type ?? pkg.licenses?.map((l) => l.type).join(' OR ') ?? 'not stated'),
    ...(repo ? { repository: repo.replace(/^git\+/, '').replace(/\.git$/, '') } : {}),
    texts,
  };
}

/**
 * Records every npm package whose code ends up in the build (the page and its workers) and
 * writes them, with their licence texts, to `third-party-licences.json` for the licences page.
 * Returns the plugin for the page build and the one for worker builds.
 */
export function licences(): { page: Plugin; worker: Plugin } {
  const dirs = new Set<string>();
  const collect = (bundle: Record<string, { type: string; modules?: Record<string, unknown> }>) => {
    for (const chunk of Object.values(bundle))
      if (chunk.type === 'chunk')
        for (const id of Object.keys(chunk.modules ?? {})) {
          const dir = packageDir(id);
          if (dir) dirs.add(dir);
        }
  };
  return {
    worker: {
      name: 'hardware-explorer-licences-worker',
      apply: 'build',
      generateBundle(_, bundle) {
        collect(bundle as never);
      },
    },
    page: {
      name: 'hardware-explorer-licences',
      apply: 'build',
      generateBundle(_, bundle) {
        collect(bundle as never);
        // Assets a package loads itself (Yosys's WebAssembly) come from the same packages.
        const list = [...dirs]
          .map(describe)
          .filter((p): p is ShippedPackage => !!p)
          .sort((a, b) => a.name.localeCompare(b.name));
        const unique = list.filter(
          (p, i) => list.findIndex((q) => q.name === p.name && q.version === p.version) === i,
        );
        this.emitFile({
          type: 'asset',
          fileName: 'third-party-licences.json',
          source: JSON.stringify(unique),
        });
      },
    },
  };
}

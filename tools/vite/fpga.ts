import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Keeps the FPGA view to the one device it uses, the iCE40 HX1K.
 *
 * @yowasp/nextpnr-ice40 fetches its whole data directory (230 MB: the chip databases of every
 * iCE40) before nextpnr can start, and names each archive in its code, so the build would also
 * ship all of it. This plugin swaps the package's loader for one that fetches a single small
 * archive holding only ice40/chipdb-1k.bin (17.9 MB, about 5.5 MB compressed), made here from the
 * package's own files. nextpnr-viewer likewise names a drawing for each of eight devices; the other
 * seven are pointed at nothing, so they are not built in.
 *
 * Both packages are pinned (package.json). Every replacement checks the exact code it replaces
 * and the database's SHA-256, so a new version fails the build here instead of misbehaving.
 */
const CHIPDB = 'ice40/chipdb-1k.bin';
const CHIPDB_SHA256 = 'aa02964924bf24738564c50f56b1aaa2aaf68c29cd04cb7328eaf911f1a981d1';
const VIRTUAL = 'virtual:hardware-explorer/hx1k-share.tar';
const DEV_URL = '/@hardware-explorer/hx1k-share.tar';
const VIEWER_KEEP = '1k-min.bin';

const require = createRequire(import.meta.url);
const nextpnrDir = () => dirname(require.resolve('@yowasp/nextpnr-ice40'));

/** Finds a file in a tar archive (ustar, as the YoWASP packages write them). */
function fromTar(tar: Buffer, name: string): Buffer {
  for (let at = 0; at + 512 <= tar.length;) {
    const header = tar.subarray(at, at + 512);
    const entry = header.subarray(0, 100).toString('latin1').replace(/\0.*$/s, '');
    if (!entry) break;
    const size = parseInt(header.subarray(124, 136).toString('latin1').trim() || '0', 8);
    if (entry === name) return tar.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error(`${name} is not in @yowasp/nextpnr-ice40's first resource archive`);
}

/** A minimal ustar archive of directories and files. */
function toTar(entries: { name: string; data?: Buffer }[]): Buffer {
  const parts: Buffer[] = [];
  for (const { name, data } of entries) {
    const h = Buffer.alloc(512);
    h.write(name, 0, 'latin1');
    h.write(data ? '0000644\0' : '0000755\0', 100, 'latin1');
    h.write('0000000\0', 108, 'latin1');
    h.write('0000000\0', 116, 'latin1');
    h.write(`${(data?.length ?? 0).toString(8).padStart(11, '0')}\0`, 124, 'latin1');
    h.write('00000000000\0', 136, 'latin1');
    h.write(data ? '0' : '5', 156, 'latin1');
    h.write('ustar\0', 257, 'latin1');
    h.write('00', 263, 'latin1');
    h.fill(' ', 148, 156);
    const sum = h.reduce((a, b) => a + b, 0);
    h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 'latin1');
    parts.push(h);
    if (data) {
      parts.push(data);
      parts.push(Buffer.alloc((512 - (data.length % 512)) % 512));
    }
  }
  parts.push(Buffer.alloc(1024));
  return Buffer.concat(parts);
}

let share: Buffer | null = null;
function hx1kShare(): Buffer {
  if (share) return share;
  const first = readFileSync(join(nextpnrDir(), 'nextpnr-ice40-resources.0.tar'));
  const chipdb = Buffer.from(fromTar(first, CHIPDB));
  const hash = createHash('sha256').update(chipdb).digest('hex');
  if (hash !== CHIPDB_SHA256) throw new Error(`${CHIPDB} changed (sha256 ${hash})`);
  // Directory entries without a trailing slash, as the package's own unpacker expects.
  share = toTar([{ name: 'ice40' }, { name: CHIPDB, data: chipdb }]);
  return share;
}

function replaceExactly(code: string, from: string | RegExp, to: string, what: string) {
  const found = typeof from === 'string' ? code.includes(from) : from.test(code);
  if (!found) throw new Error(`hardware-explorer-fpga: ${what} not found; the package changed`);
  return code.replace(from, to);
}

export function fpga(): Plugin {
  let refId: string | null = null;
  let building = false;
  return {
    name: 'hardware-explorer-fpga',
    // Before Vite's own handling of new URL(…, import.meta.url), which would ship every archive.
    enforce: 'pre',
    configResolved(config) {
      building = config.command === 'build';
    },
    configureServer(server) {
      server.middlewares.use(DEV_URL, (_req, res) => {
        res.setHeader('Content-Type', 'application/x-tar');
        res.end(hx1kShare());
      });
    },
    resolveId(id) {
      return id === VIRTUAL ? `\0${VIRTUAL}` : null;
    },
    load(id) {
      if (id !== `\0${VIRTUAL}`) return null;
      if (!building) return `export default ${JSON.stringify(DEV_URL)};`;
      refId ??= this.emitFile({ type: 'asset', name: 'hx1k-share.tar', source: hx1kShare() });
      return `export default import.meta.ROLLUP_FILE_URL_${refId};`;
    },
    transform(code, id) {
      const path = id.split('?')[0]!;
      if (path.endsWith('@yowasp/nextpnr-ice40/gen/bundle.js')) {
        let out = replaceExactly(
          code,
          /var filesystem = async \(fetch3\) => \{\n {2}var chunks = \[\];\n(?: {2}chunks\.push\(await fetch3\(new URL\("\.\/nextpnr-ice40-resources\.\d\.tar", import\.meta\.url\)\)\.then\(\(resp\) => resp\.arrayBuffer\(\)\)\);\n){5}/,
          `var filesystem = async (fetch3) => {\n  var chunks = [];\n  chunks.push(await fetch3(new URL(__hx1kShare, self.location.href)).then((resp) => resp.arrayBuffer()));\n`,
          "nextpnr's resource loader",
        );
        out = replaceExactly(
          out,
          /var totalSize = \d+;/,
          `var totalSize = ${hx1kShare().length};`,
          "nextpnr's resource size",
        );
        // Each tool's fallback loader names its file with a template literal, which Vite would
        // turn into a glob of the whole folder (every archive). The runtime always passes the
        // modules, so the fallback is never used; plain concatenation keeps Vite out of it.
        const fallback =
          'getCoreModule = (name) => fetchCompile(new URL(`./${name}`, import.meta.url));';
        if (out.split(fallback).length - 1 !== 5)
          throw new Error("hardware-explorer-fpga: nextpnr's module fallbacks changed");
        out = out.replaceAll(
          fallback,
          'getCoreModule = (name) => fetchCompile(new URL("./" + name, import.meta.url));',
        );
        return { code: `import __hx1kShare from ${JSON.stringify(VIRTUAL)};\n${out}`, map: null };
      }
      if (path.endsWith('nextpnr-viewer/dist/index.js')) {
        let out = code;
        for (const m of code.matchAll(/new URL\('assets\/([\w-]+-min\.bin)', import\.meta\.url\)/g))
          if (m[1] !== VIEWER_KEEP) out = out.replace(m[0], "new URL('about:blank')");
        if (!out.includes(`assets/${VIEWER_KEEP}`))
          throw new Error('hardware-explorer-fpga: the viewer no longer names the HX1K drawing');
        // The viewer tells its worker which renderer class to use by the class's name, which
        // minification changes; the worker looks it up by its real export name.
        out = replaceExactly(
          out,
          'viewerClass.name, offscreenCanvas',
          "({ ecp5: 'ViewerECP5', ice40: 'ViewerICE40' })[family], offscreenCanvas",
          "the viewer's renderer class lookup",
        );
        return { code: out, map: null };
      }
      return null;
    },
  };
}

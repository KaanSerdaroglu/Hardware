/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { parse } from 'yaml';
import { fpga } from './tools/vite/fpga.ts';
import { licences } from './tools/vite/licences.ts';

/**
 * Cards are Markdown with YAML front matter. Imported with "?card", a card arrives already split
 * into data and body, so the YAML parser stays out of the browser bundle.
 */
function cards(): Plugin {
  return {
    name: 'hardware-explorer-cards',
    load(id) {
      if (!id.endsWith('.md?card')) return null;
      const raw = readFileSync(id.slice(0, -'?card'.length), 'utf8');
      // The same split as app/lib/frontmatter.ts, which the content checker uses.
      const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
      if (!m) throw new Error(`${id}: missing YAML front matter`);
      const card = { data: parse(m[1] ?? '') ?? {}, body: (m[2] ?? '').trim() };
      return `export default ${JSON.stringify(card)};`;
    },
  };
}

// GitHub Pages serves the site from /<repo-name>/. The deploy workflow passes
// --base, so local development keeps the default "/".
// Inside the dev container the servers must listen beyond the container's own loopback so
// Docker can forward them; the ports are published to the Mac's 127.0.0.1 only.
const inContainer = process.env.DEVCONTAINER === 'true';

/** A stub's absolute path: the dev server's dependency pre-bundler needs real file paths. */
const stub = (file: string) =>
  fileURLToPath(new URL(`./app/lib/logic/stubs/${file}`, import.meta.url));

// Lists the npm packages that ship, with their licence texts, for the licences page.
const shipped = licences();

export default defineConfig({
  plugins: [react(), cards(), shipped.page, fpga()],
  resolve: {
    alias: [
      // See app/lib/logic/stubs/: DigitalJS imports these, the logic lab does not use them.
      { find: /^elkjs\/lib\/elk\.bundled\.js$/, replacement: stub('elk.ts') },
      {
        find: /^jquery-ui\/themes\/base\/all\.css$/,
        replacement: stub('empty.css'),
      },
      {
        find: /^jquery-ui\/ui\/widgets\/dialog\.js$/,
        replacement: stub('empty.ts'),
      },
    ],
  },
  server: { host: inContainer || undefined },
  preview: { host: inContainer || undefined },
  build: {
    target: 'es2022',
    sourcemap: true,
    // three.js is ~1 MB minified; it loads only when the 3D board opens.
    chunkSizeWarningLimit: 1300,
  },
  worker: {
    format: 'es',
    plugins: () => [shipped.worker, fpga()],
  },
  // Yosys, nextpnr and nextpnr-viewer find their WebAssembly next to their own modules
  // (new URL(…, import.meta.url)), which pre-bundling would break.
  optimizeDeps: { exclude: ['@yowasp/yosys', '@yowasp/nextpnr-ice40', 'nextpnr-viewer'] },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    css: false,
    // DigitalJS's Node entry imports JointJS (CommonJS) by name; bundling both lets that work.
    server: { deps: { inline: ['digitaljs', '@joint/core'] } },
  },
});

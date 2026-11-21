/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { parse } from 'yaml';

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

export default defineConfig({
  plugins: [react(), cards()],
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
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    css: false,
  },
});

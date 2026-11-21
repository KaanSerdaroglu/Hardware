/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the site from /<repo-name>/. The deploy workflow passes
// --base, so local development keeps the default "/".
// Inside the dev container the servers must listen beyond the container's own loopback so
// Docker can forward them; the ports are published to the Mac's 127.0.0.1 only.
const inContainer = process.env.DEVCONTAINER === 'true';

export default defineConfig({
  plugins: [react()],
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

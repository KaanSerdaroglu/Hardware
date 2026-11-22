/// <reference lib="webworker" />
/**
 * The in-browser compiler: avr-gcc's cc1plus with binutils' as and ld, built to WebAssembly by
 * tools/compiler/build.sh. It downloads on the first compile, checks every file against the
 * hashes in public/compiler/manifest.json, and compiles each sketch off the main thread.
 */
import { CompilerManifestSchema } from '../../schemas/compiler';
import type { FromCompiler, ToCompiler } from './protocol';
import { compileSketch, type ToolFactory, type ToolchainParts, type ToolName } from './toolchain';

declare const self: DedicatedWorkerGlobalScope;

const base = new URL(`${import.meta.env.BASE_URL}compiler/`, self.location.href);
const post = (m: FromCompiler) => self.postMessage(m);

async function sha256(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Downloads every file, reporting progress across all of them. */
async function download(files: { file: string; bytes: number; sha256: string }[]) {
  const total = files.reduce((n, f) => n + f.bytes, 0);
  let loaded = 0;
  let last = 0;
  return Promise.all(
    files.map(async (f) => {
      // The hash in the URL lets the service worker keep this exact file for offline use.
      const res = await fetch(new URL(`${f.file}?v=${f.sha256.slice(0, 16)}`, base));
      if (!res.ok || !res.body) throw new Error(`could not download ${f.file} (${res.status})`);
      const out = new Uint8Array(f.bytes);
      let at = 0;
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (at + value.length > out.length) throw new Error(`${f.file} is larger than expected`);
        out.set(value, at);
        at += value.length;
        loaded += value.length;
        const now = performance.now();
        if (now - last > 100) {
          last = now;
          post({ type: 'progress', loaded, total });
        }
      }
      if (at !== f.bytes || (await sha256(out)) !== f.sha256)
        throw new Error(`${f.file} does not match the compiler’s manifest`);
      return out;
    }),
  ).finally(() => post({ type: 'progress', loaded, total }));
}

let parts: Promise<ToolchainParts> | null = null;

async function load(): Promise<ToolchainParts> {
  const t0 = performance.now();
  const res = await fetch(new URL('manifest.json', base));
  if (!res.ok) throw new Error(`could not download the compiler (${res.status})`);
  const manifest = CompilerManifestSchema.parse(await res.json());
  const names: ToolName[] = ['cc1plus', 'as', 'ld'];
  const [sysroot, ...rest] = await download([
    manifest.sysroot,
    ...names.flatMap((n) => [manifest.tools[n].wasm, manifest.tools[n].js]),
  ]);
  const tools = Object.fromEntries(
    await Promise.all(
      names.map(async (n, i) => {
        // The module is imported from the bytes just checked, not fetched a second time.
        const url = URL.createObjectURL(new Blob([rest[2 * i + 1]!], { type: 'text/javascript' }));
        try {
          const [wasm, mod] = await Promise.all([
            WebAssembly.compile(rest[2 * i]! as Uint8Array<ArrayBuffer>),
            import(/* @vite-ignore */ url) as Promise<{ default: ToolFactory }>,
          ]);
          return [n, { factory: mod.default, wasm }];
        } finally {
          URL.revokeObjectURL(url);
        }
      }),
    ),
  ) as ToolchainParts['tools'];
  post({ type: 'ready', ms: performance.now() - t0 });
  return { manifest, sysroot: sysroot!, tools };
}

self.onmessage = async (e: MessageEvent<ToCompiler>) => {
  const message = e.data;
  try {
    parts ??= load();
    const ready = await parts;
    if (message.type === 'compile') {
      const t0 = performance.now();
      const result = await compileSketch(ready, message.source);
      post({ type: 'result', id: message.id, result, ms: performance.now() - t0 });
    }
  } catch (err) {
    // A failed download can be retried with the next message.
    parts = null;
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};

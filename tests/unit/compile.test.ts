// @vitest-environment node
/**
 * The in-browser compiler, run in Node: every demo must compile to exactly the bytes and line
 * table that arduino-cli produced (public/sketches/, content/sketches/manifest.json), and a
 * mistake must come back as GCC's own message on the right line.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { CompilerManifestSchema, type SketchManifest } from '../../app/schemas';
import {
  compileSketch,
  librariesFor,
  type ToolFactory,
  type ToolchainParts,
  type ToolName,
} from '../../app/lib/compile/toolchain';

const root = join(import.meta.dirname, '..', '..');
const dir = join(root, 'public', 'compiler');
const sketches = JSON.parse(
  readFileSync(join(root, 'content', 'sketches', 'manifest.json'), 'utf8'),
) as SketchManifest;

let parts: ToolchainParts;

beforeAll(async () => {
  const manifest = CompilerManifestSchema.parse(
    JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')),
  );
  const names: ToolName[] = ['cc1plus', 'as', 'ld'];
  const tools = Object.fromEntries(
    await Promise.all(
      names.map(async (n) => {
        const mod = (await import(
          /* @vite-ignore */ pathToFileURL(join(dir, manifest.tools[n].js.file)).href
        )) as { default: ToolFactory };
        const wasm = await WebAssembly.compile(
          readFileSync(join(dir, manifest.tools[n].wasm.file)),
        );
        return [n, { factory: mod.default, wasm }];
      }),
    ),
  ) as ToolchainParts['tools'];
  parts = { manifest, sysroot: new Uint8Array(readFileSync(join(dir, 'sysroot.bin'))), tools };
}, 60_000);

describe('the in-browser compiler', () => {
  for (const s of sketches.sketches)
    it(`compiles ${s.id} to the committed bytes and line table`, async () => {
      const source = readFileSync(join(root, 'content', 'sketches', s.id, `${s.id}.ino`), 'utf8');
      const result = await compileSketch(parts, source);
      if (!result.ok) throw new Error(result.log);
      expect(result.hex).toBe(readFileSync(join(root, 'public', s.hex), 'utf8'));
      expect(result.lines).toEqual(s.lines);
      expect(result.bytes).toBe(s.bytes);
    }, 60_000);

  it('reports a mistake with GCC’s message on the sketch’s line', async () => {
    const result = await compileSketch(
      parts,
      'void setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH)\n  delay(500);\n}\n',
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.stage).toBe('cc1plus');
    expect(result.log).toContain("error: expected ';' before 'delay'");
    expect(result.diagnostics[0]).toMatchObject({ line: 7, severity: 'error' });
  }, 60_000);

  it('calls a function defined further down, as the Arduino IDE allows', async () => {
    const result = await compileSketch(
      parts,
      'void setup() {\n  blinkTimes(3);\n}\n\nvoid loop() {}\n\nvoid blinkTimes(int n) {\n  for (int i = 0; i < n; i++) delay(1);\n}\n',
    );
    expect(result.ok, result.ok ? '' : result.log).toBe(true);
  }, 60_000);

  it('reports a missing function as the linker’s error on its line', async () => {
    const result = await compileSketch(
      parts,
      'extern void nowhere();\nvoid setup() {\n  nowhere();\n}\nvoid loop() {}\n',
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.stage).toBe('ld');
    expect(result.log).toContain('undefined reference to `nowhere()');
    expect(result.diagnostics.some((d) => d.line === 3)).toBe(true);
  }, 60_000);

  it('links only the libraries a sketch includes', () => {
    const libs = parts.manifest.libraries;
    expect(librariesFor('#include <Wire.h>\n#include "SPI.h"\n', libs).map((l) => l.name)).toEqual([
      'SPI',
      'Wire',
    ]);
    expect(librariesFor('// #include <Wire.h> is not used\n', libs)).toEqual([]);
  });
});

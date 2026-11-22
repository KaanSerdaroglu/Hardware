import type { CompilerLibrary, CompilerManifest } from '../../schemas';
import { hexDataBytes } from '../sim/hex';
import { elfToHex, lineTable } from './elf';
import {
  AVR_LIB,
  CORE_ARCHIVE,
  CORE_INCLUDE,
  GCC_LIB,
  PREFIX,
  SKETCH_DIR,
  VARIANT_INCLUDE,
} from './paths';
import { sketchToCpp } from './sketch';

/** The part of an Emscripten module the toolchain uses. */
export interface ToolModule {
  FS: {
    mkdirTree(path: string): void;
    writeFile(path: string, data: Uint8Array | string, opts?: { canOwn?: boolean }): void;
    readFile(path: string): Uint8Array;
    analyzePath(path: string): { exists: boolean };
  };
  callMain(args: string[]): number;
}
export type ToolFactory = (options: Record<string, unknown>) => Promise<ToolModule>;
export type ToolName = 'cc1plus' | 'as' | 'ld';

/** Everything the toolchain needs, already downloaded and compiled. */
export interface ToolchainParts {
  manifest: CompilerManifest;
  sysroot: Uint8Array;
  tools: Record<ToolName, { factory: ToolFactory; wasm: WebAssembly.Module }>;
}

/** Flash the bootloader leaves for a sketch on the Uno (32 KB less 512 bytes). */
export const FLASH_BYTES = 32_256;
export const SKETCH_NAME = 'sketch.ino';
const SKETCH = `${SKETCH_DIR}/${SKETCH_NAME}`;

/** A line GCC or the linker reported in the learner's sketch. */
export interface Diagnostic {
  line: number;
  column: number | null;
  severity: 'error' | 'warning' | 'note';
  text: string;
}

export type CompileResult =
  | {
      ok: true;
      hex: string;
      lines: [number, number][];
      bytes: number;
      libraries: string[];
      log: string;
      ms: Record<ToolName, number>;
    }
  | { ok: false; stage: ToolName | 'size'; log: string; diagnostics: Diagnostic[] };

/** The libraries a sketch includes, in the order the manifest lists them. */
export function librariesFor(source: string, libraries: CompilerLibrary[]): CompilerLibrary[] {
  const headers = new Set(
    [...source.matchAll(/^[ \t]*#[ \t]*include[ \t]*[<"]([^>"]+)[>"]/gm)].map((m) => m[1]!),
  );
  return libraries.filter((l) => headers.has(l.header));
}

/**
 * The arguments the avr-gcc driver passes to cc1plus, as for an Arduino IDE build of an Uno
 * sketch with the demos' flags (from `avr-g++ -###`), plus plain-text diagnostics.
 */
export function cc1plusArgs(libraries: CompilerLibrary[], flags: string): string[] {
  return [
    '-quiet',
    '-I', CORE_INCLUDE,
    '-I', VARIANT_INCLUDE,
    ...libraries.flatMap((l) => ['-I', l.include]),
    '-imultilib', 'avr5',
    '-iprefix', `${GCC_LIB}/`,
    '-D__AVR_ATmega328P__',
    '-D__AVR_DEVICE_NAME__=atmega328p',
    '-D', 'F_CPU=16000000L',
    '-D', 'ARDUINO=10607',
    '-D', 'ARDUINO_AVR_UNO',
    '-D', 'ARDUINO_ARCH_AVR',
    `${SKETCH}.cpp`,
    '-mn-flash=1', '-mno-skip-bug',
    '-quiet',
    '-dumpbase', `${SKETCH_NAME}.cpp`,
    '-mmcu=avr5',
    '-auxbase-strip', `${SKETCH}.cpp.o`,
    '-g', '-Os', ...flags.split(' ').filter((f) => f !== '-fno-lto'),
    '-Wno-error=narrowing', '-w', '-std=gnu++11', '-fpermissive', '-fno-exceptions',
    '-ffunction-sections', '-fdata-sections', '-fno-threadsafe-statics', '-fno-lto',
    '-mn-flash=1', '-mno-skip-bug', '-fno-rtti', '-fno-enforce-eh-specs', '-fno-exceptions',
    '-fdiagnostics-color=never',
    '-o', `${SKETCH_DIR}/sketch.s`,
  ]; // prettier-ignore
}

export const asArgs = (): string[] => [
  '-mmcu=avr5', '-mno-skip-bug', '-o', `${SKETCH}.cpp.o`, `${SKETCH_DIR}/sketch.s`,
]; // prettier-ignore

/** The linker command collect2 runs for the Uno (from `avr-gcc -###`). */
export const ldArgs = (libraries: CompilerLibrary[]): string[] => [
  '-mavr5', '-Tdata', '0x800100',
  '-o', `${SKETCH_DIR}/sketch.elf`,
  `${AVR_LIB}/avr5/crtatmega328p.o`,
  `-L${SKETCH_DIR}`,
  `-L${GCC_LIB}/avr5`, `-L${AVR_LIB}/avr5`, `-L${GCC_LIB}`, `-L${PREFIX}/lib/gcc`, `-L${AVR_LIB}`,
  '--gc-sections',
  `${SKETCH}.cpp.o`,
  ...libraries.flatMap((l) => l.objects),
  CORE_ARCHIVE,
  '-lm', '--start-group', '-lgcc', '-lm', '-lc', '-latmega328p', '--end-group',
]; // prettier-ignore

/** Lines of the sketch that GCC's or the linker's messages point at. */
export function diagnostics(log: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const re = new RegExp(
    `^${SKETCH.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}:(\\d+)(?::(\\d+))?: (?:(error|warning|note): )?(.*)$`,
    'gm',
  );
  for (const m of log.matchAll(re))
    out.push({
      line: Number(m[1]),
      column: m[2] ? Number(m[2]) : null,
      // The linker's messages ("undefined reference to …") carry no severity: they are errors.
      severity: (m[3] as Diagnostic['severity'] | undefined) ?? 'error',
      text: m[4]!,
    });
  return out;
}

/**
 * Where each tool sits in an installed avr-gcc. ld finds its default linker scripts relative to
 * its own path, as the native one does.
 */
const PROGRAM: Record<ToolName, string> = {
  cc1plus: `${PREFIX}/libexec/gcc/avr/7.3.0/cc1plus`,
  as: `${PREFIX}/avr/bin/as`,
  ld: `${PREFIX}/avr/bin/ld`,
};

/** Runs one tool in a fresh instance (GCC keeps global state, so an instance runs once). */
async function run(
  tool: { factory: ToolFactory; wasm: WebAssembly.Module },
  name: ToolName,
  args: string[],
  files: [string, Uint8Array][],
) {
  let log = '';
  const mod = await tool.factory({
    instantiateWasm(
      imports: WebAssembly.Imports,
      done: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void,
    ) {
      void WebAssembly.instantiate(tool.wasm, imports).then((instance) =>
        done(instance, tool.wasm),
      );
      return {};
    },
    print: (s: string) => (log += `${s}\n`),
    printErr: (s: string) => (log += `${s}\n`),
    // exit() ends the tool's run, not the page or the Node process running the tests.
    quit: (_status: number, toThrow: unknown) => {
      throw toThrow;
    },
    thisProgram: PROGRAM[name],
  });
  const made = new Set<string>();
  // The tool's own file, so that resolving its path (to find ld's scripts) succeeds.
  for (const [path, data] of [[PROGRAM[name], new Uint8Array()], ...files] as const) {
    const dir = path.slice(0, path.lastIndexOf('/'));
    if (!made.has(dir)) {
      mod.FS.mkdirTree(dir);
      made.add(dir);
    }
    mod.FS.writeFile(path, data, { canOwn: true });
  }
  const code = mod.callMain(args);
  return { code, log, mod };
}

/**
 * Compiles, assembles and links one sketch with the precompiled core and libraries. The sysroot
 * files each tool needs are written into that tool's own file system.
 */
export async function compileSketch(
  parts: ToolchainParts,
  source: string,
  now: () => number = () => performance.now(),
): Promise<CompileResult> {
  const { manifest, sysroot, tools } = parts;
  const libraries = librariesFor(source, manifest.libraries);
  const sys = (keep: (path: string) => boolean): [string, Uint8Array][] =>
    manifest.sysroot.files
      .filter(([path]) => keep(path))
      .map(([path, offset, length]) => [path, sysroot.subarray(offset, offset + length)]);
  const headers = sys((p) => p.endsWith('.h'));
  const objects = sys((p) => !p.endsWith('.h'));
  const enc = new TextEncoder();
  const ms = { cc1plus: 0, as: 0, ld: 0 };
  let log = '';

  let t = now();
  const cc = await run(tools.cc1plus, 'cc1plus', cc1plusArgs(libraries, manifest.flags), [
    ...headers,
    [`${SKETCH}.cpp`, enc.encode(sketchToCpp(source, SKETCH))],
  ]);
  ms.cc1plus = now() - t;
  log += cc.log;
  if (cc.code !== 0) return { ok: false, stage: 'cc1plus', log, diagnostics: diagnostics(log) };
  const asm = cc.mod.FS.readFile(`${SKETCH_DIR}/sketch.s`);

  t = now();
  const as = await run(tools.as, 'as', asArgs(), [[`${SKETCH_DIR}/sketch.s`, asm]]);
  ms.as = now() - t;
  log += as.log;
  if (as.code !== 0) return { ok: false, stage: 'as', log, diagnostics: diagnostics(log) };
  const object = as.mod.FS.readFile(`${SKETCH}.cpp.o`);

  t = now();
  const ld = await run(tools.ld, 'ld', ldArgs(libraries), [
    ...objects,
    [`${SKETCH}.cpp.o`, object],
  ]);
  ms.ld = now() - t;
  log += ld.log;
  if (ld.code !== 0) return { ok: false, stage: 'ld', log, diagnostics: diagnostics(log) };
  const elf = ld.mod.FS.readFile(`${SKETCH_DIR}/sketch.elf`);

  const hex = elfToHex(elf);
  const bytes = hexDataBytes(hex);
  if (bytes > FLASH_BYTES)
    return {
      ok: false,
      stage: 'size',
      log: `${log}The program is ${bytes} bytes; the Uno has room for ${FLASH_BYTES}.\n`,
      diagnostics: [],
    };
  return {
    ok: true,
    hex,
    lines: lineTable(elf, SKETCH_NAME),
    bytes,
    libraries: libraries.map((l) => l.name),
    log,
    ms,
  };
}

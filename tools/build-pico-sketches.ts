/**
 * Builds what the simulated Raspberry Pi Pico runs, with the pinned toolchain from
 * tools/pico/setup-pico.sh:
 *
 *   public/sketches/pico/bootrom.bin      the RP2040 boot ROM, from Raspberry Pi's source (tag b2)
 *                                         without its restricted float routines
 *                                         (tools/pico/bootrom/, docs/simulation-differences.md)
 *   public/sketches/pico/<id>.hex         each demo in content/pico/sketches/<id>/
 *   content/pico/sketches/manifest.json   hashes, sizes, line tables and tool versions
 *
 * The demos are plain pico-sdk C, compiled with -Og so each line keeps its own instructions, and
 * with the compiler's floating point instead of the ROM's (which our ROM leaves out). The ELF
 * files are turned into Intel HEX and line tables by the app's own readers (app/lib/compile/elf.ts),
 * so no picotool is needed.
 *
 *   npm run build:pico-sketches             # build and write the files
 *   npm run build:pico-sketches -- --check  # build elsewhere and compare (as CI does)
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { elfToHex, lineTable } from '../app/lib/compile/elf';
import type { PicoSketchManifest } from '../app/schemas';

const root = resolve(import.meta.dirname, '..');
const home = join(root, 'tools', '.cache', 'pico');
const arm = join(home, 'arm', 'bin');
const cmake = join(home, 'cmake', 'bin', 'cmake');
const sdk = join(home, 'pico-sdk');
const sketchesDir = join(root, 'content', 'pico', 'sketches');
const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
/** pico-sdk's float and double from the compiler (libgcc), not the ROM's. */
const FLOAT_IMPL = 'compiler';

for (const need of [join(arm, 'arm-none-eabi-gcc'), cmake, sdk])
  if (!existsSync(need)) {
    console.error(`${need} is missing: run tools/pico/setup-pico.sh first.`);
    process.exit(1);
  }

const check = process.argv.includes('--check');
const outDir = check
  ? mkdtempSync(join(tmpdir(), 'pico-'))
  : join(root, 'public', 'sketches', 'pico');
mkdirSync(outDir, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'pico-build-'));
const env = { ...process.env, PICO_TOOLCHAIN_PATH: arm, PICO_SDK_PATH: sdk };
const run = (cmd: string, args: string[], cwd: string) =>
  execFileSync(cmd, args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// 1. The boot ROM: Raspberry Pi's source, with our two documented changes.
const romSrc = join(work, 'bootrom');
cpSync(join(home, 'pico-bootrom'), romSrc, { recursive: true });
execFileSync(
  'patch',
  ['-p1', '-s', '-i', join(root, 'tools', 'pico', 'bootrom', 'leave-out-float.patch')],
  {
    cwd: romSrc,
  },
);
cpSync(join(root, 'tools', 'pico', 'bootrom', 'no-float.S'), join(romSrc, 'bootrom', 'no-float.S'));
// Built inside its source tree: the ROM records its git revision from there.
const romBuild = join(romSrc, 'build');
mkdirSync(romBuild);
// Debug, as the chip's ROM was built; C11, as the 2020 source expects (GCC 15 defaults to C23).
run(
  cmake,
  [
    '-S',
    romSrc,
    '-B',
    romBuild,
    '-DCMAKE_BUILD_TYPE=Debug',
    '-DCMAKE_C_STANDARD=11',
    '-DCMAKE_C_EXTENSIONS=ON',
  ],
  romBuild,
);
run(cmake, ['--build', romBuild, '-j8'], romBuild);
const bootrom = readFileSync(join(romBuild, 'bootrom.bin'));
if (bootrom.length !== 16 * 1024)
  throw new Error(`the boot ROM is ${bootrom.length} bytes, not 16 KB`);
writeFileSync(join(outDir, 'bootrom.bin'), bootrom);
// BSD-3-Clause: the copyright notice and licence travel with the binary.
cpSync(join(romSrc, 'LICENSE.TXT'), join(outDir, 'bootrom-LICENSE.txt'));
console.log(`bootrom: ${bootrom.length} bytes`);

// 2. The demos, as one CMake project.
const ids = readdirSync(sketchesDir)
  .filter((id) => existsSync(join(sketchesDir, id, `${id}.c`)))
  .sort();
const project = join(work, 'demos');
mkdirSync(project);
writeFileSync(
  join(project, 'CMakeLists.txt'),
  `cmake_minimum_required(VERSION 3.13)
include(${sdk}/pico_sdk_init.cmake)
project(pico_demos C CXX ASM)
pico_sdk_init()
${ids
  .map((id) => {
    const dir = join(sketchesDir, id);
    const pio = existsSync(join(dir, `${id}.pio`));
    return `add_executable(${id} ${dir}/${id}.c)
target_link_libraries(${id} pico_stdlib hardware_pwm hardware_adc hardware_pio)
${pio ? `pico_generate_pio_header(${id} ${dir}/${id}.pio)\n` : ''}pico_set_float_implementation(${id} ${FLOAT_IMPL})
pico_set_double_implementation(${id} ${FLOAT_IMPL})
pico_enable_stdio_uart(${id} 1)
pico_enable_stdio_usb(${id} 0)
target_compile_options(${id} PRIVATE -Og -g -gdwarf-4)`;
  })
  .join('\n')}
`,
);
const build = join(project, 'build');
mkdirSync(build);
// Debug: -Og -g, so each line of a demo keeps its own instructions for line stepping.
run(cmake, ['-S', project, '-B', build, '-DCMAKE_BUILD_TYPE=Debug', '-DPICO_BOARD=pico'], build);
run(cmake, ['--build', build, '-j8'], build);

const gccVersion = run(join(arm, 'arm-none-eabi-gcc'), ['--version'], build).split('\n')[0]!;
const manifest: PicoSketchManifest = {
  board: 'pico',
  toolchain: gccVersion,
  sdk: `pico-sdk ${run('git', ['-C', sdk, 'describe', '--tags'], build).trim()}`,
  flags: `-Og -g -gdwarf-4, float and double from the ${FLOAT_IMPL}`,
  bootrom: { file: 'sketches/pico/bootrom.bin', sha256: sha256(bootrom) },
  sketches: [],
};
for (const id of ids) {
  const elf = new Uint8Array(readFileSync(join(build, `${id}.elf`)));
  const hex = elfToHex(elf);
  writeFileSync(join(outDir, `${id}.hex`), hex);
  const source = readFileSync(join(sketchesDir, id, `${id}.c`));
  manifest.sketches.push({
    id,
    hex: `sketches/pico/${id}.hex`,
    sha256: sha256(hex),
    sourceSha256: sha256(source),
    bytes: hex
      .split('\n')
      .reduce((n, l) => (l.slice(7, 9) === '00' ? n + parseInt(l.slice(1, 3), 16) : n), 0),
    lines: lineTable(elf, `${id}.c`),
  });
  console.log(
    `${id}: ${manifest.sketches.at(-1)!.bytes} bytes, ${manifest.sketches.at(-1)!.lines.length} line rows`,
  );
}

const manifestPath = join(sketchesDir, 'manifest.json');
const text = `${JSON.stringify(manifest, null, 2)}\n`;
if (check) {
  const committed = existsSync(manifestPath) ? readFileSync(manifestPath, 'utf8') : '';
  if (committed !== text) {
    console.error('The rebuilt boot ROM or demos differ from content/pico/sketches/manifest.json.');
    process.exit(1);
  }
  console.log('Committed Pico boot ROM and demos match a fresh build.');
} else {
  writeFileSync(manifestPath, text);
  console.log(`Wrote ${ids.length} Pico demos and the boot ROM.`);
}

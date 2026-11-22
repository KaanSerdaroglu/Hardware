/**
 * Writes the in-browser compiler's sysroot and manifest:
 *
 *   public/compiler/sysroot.bin    every header and library the compiler reads, one after another
 *   public/compiler/manifest.json  where each file sits in sysroot.bin, the libraries, and the
 *                                  hashes of the tools from tools/compiler/build.sh
 *
 * The headers, avr-libc, libgcc and linker scripts come from the pinned avr-gcc that
 * tools/sketches/setup-arduino.sh installs. Arduino's core and the bundled libraries (SPI, Wire,
 * EEPROM, SoftwareSerial) are compiled here with that toolchain and the demos' flags, so the
 * browser only compiles the learner's sketch. Debug information is stripped from the libraries:
 * the browser only needs the sketch's own line table.
 *
 *   npm run build:compiler-sysroot            # write the files
 *   npm run build:compiler-sysroot -- --check # rebuild elsewhere and compare (as CI does)
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import type { CompilerLibrary, CompilerManifest } from '../app/schemas';
import {
  ARDUINO,
  AVR_LIB,
  CORE_ARCHIVE,
  CORE_INCLUDE,
  GCC_LIB,
  PREFIX,
  VARIANT_INCLUDE,
} from '../app/lib/compile/paths';

const root = resolve(import.meta.dirname, '..');
const home = join(root, 'tools', '.cache', 'arduino');
const cli = join(home, 'bin', 'arduino-cli');
const TOOLCHAIN = '7.3.0-atmel3.6.1-arduino7';
const CORE_VERSION = '1.8.8';
const EMSDK = '6.0.13';
const STEP_FLAGS = '-Og -fno-lto';
const packages = join(home, 'data', 'packages', 'arduino');
const gcc = join(packages, 'tools', 'avr-gcc', TOOLCHAIN);
const core = join(packages, 'hardware', 'avr', CORE_VERSION);
const env = {
  ...process.env,
  ARDUINO_DIRECTORIES_DATA: join(home, 'data'),
  ARDUINO_DIRECTORIES_DOWNLOADS: join(home, 'staging'),
  ARDUINO_DIRECTORIES_USER: join(home, 'user'),
  ARDUINO_UPDATER_ENABLE_NOTIFICATION: 'false',
};
/** The libraries that ship with the AVR core and work on the Uno, and the header that pulls each in. */
const LIBRARIES = [
  { name: 'SPI', header: 'SPI.h' },
  { name: 'Wire', header: 'Wire.h' },
  { name: 'EEPROM', header: 'EEPROM.h' },
  { name: 'SoftwareSerial', header: 'SoftwareSerial.h' },
];

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );

if (!existsSync(cli)) {
  console.error('arduino-cli is missing: run tools/sketches/setup-arduino.sh first.');
  process.exit(1);
}
const check = process.argv.includes('--check');
const outDir = check ? mkdtempSync(join(tmpdir(), 'compiler-')) : join(root, 'public', 'compiler');
mkdirSync(outDir, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'sysroot-'));

// 1. Compile the core and every library, exactly as for a demo that uses them all.
const sketch = join(work, 'sysroot');
mkdirSync(sketch);
writeFileSync(
  join(sketch, 'sysroot.ino'),
  `${LIBRARIES.map((l) => `#include <${l.header}>`).join('\n')}\nvoid setup() {}\nvoid loop() {}\n`,
);
const build = join(work, 'build');
const log = execFileSync(
  cli,
  [
    'compile',
    '--clean',
    '-v',
    '--fqbn',
    'arduino:avr:uno',
    '--build-path',
    build,
    ...['compiler.c.extra_flags', 'compiler.cpp.extra_flags', 'compiler.c.elf.extra_flags'].flatMap(
      (key) => ['--build-property', `${key}=${STEP_FLAGS}`],
    ),
    sketch,
  ],
  { env, encoding: 'utf8' },
);
// The link line lists the library objects in the order arduino-cli links them.
const link = log.split('\n').find((l) => l.includes(' -o ') && l.includes('.ino.elf'));
if (!link) throw new Error('could not find the link command in arduino-cli’s output');
const linked = link
  .split(' ')
  .filter((a) => a.startsWith(join(build, 'libraries')) && a.endsWith('.o'));

// 2. Gather every file under its path in the virtual file system.
const files = new Map<string, Buffer>();
const strip = (file: string) => {
  const copy = join(work, 'strip', relative(work, file).replaceAll('/', '_'));
  mkdirSync(dirname(copy), { recursive: true });
  copyFileSync(file, copy);
  // -D: deterministic archives (no timestamps), so the sysroot rebuilds byte for byte.
  execFileSync(join(gcc, 'bin', 'avr-strip'), ['--strip-debug', '-D', copy]);
  return readFileSync(copy);
};
const addTree = (from: string, to: string, keep: (rel: string) => boolean = () => true) => {
  for (const file of walk(from)) {
    const rel = relative(from, file);
    if (keep(rel)) files.set(`${to}/${rel}`, readFileSync(file));
  }
};

addTree(join(gcc, 'lib', 'gcc', 'avr', '7.3.0', 'include'), `${GCC_LIB}/include`);
addTree(join(gcc, 'lib', 'gcc', 'avr', '7.3.0', 'include-fixed'), `${GCC_LIB}/include-fixed`);
files.set(
  `${GCC_LIB}/avr5/libgcc.a`,
  strip(join(gcc, 'lib', 'gcc', 'avr', '7.3.0', 'avr5', 'libgcc.a')),
);
// avr-libc's headers, without the register definitions of every other AVR chip.
addTree(
  join(gcc, 'avr', 'include'),
  `${PREFIX}/avr/include`,
  (rel) => !/^avr\/io(?!\.h$|m328p\.h$)/.test(rel),
);
for (const f of ['crtatmega328p.o', 'libc.a', 'libm.a', 'libatmega328p.a'])
  files.set(`${AVR_LIB}/avr5/${f}`, strip(join(gcc, 'avr', 'lib', 'avr5', f)));
for (const f of readdirSync(join(gcc, 'avr', 'lib', 'ldscripts')).filter((f) => /^avr5\.x/.test(f)))
  files.set(`${AVR_LIB}/ldscripts/${f}`, readFileSync(join(gcc, 'avr', 'lib', 'ldscripts', f)));
addTree(join(core, 'cores', 'arduino'), CORE_INCLUDE, (rel) => rel.endsWith('.h'));
addTree(join(core, 'variants', 'standard'), VARIANT_INCLUDE, (rel) => rel.endsWith('.h'));
files.set(CORE_ARCHIVE, strip(join(build, 'core', 'core.a')));

const libraries: CompilerLibrary[] = LIBRARIES.map(({ name, header }) => {
  const include = `${ARDUINO}/libraries/${name}/src`;
  addTree(join(core, 'libraries', name, 'src'), include, (rel) => rel.endsWith('.h'));
  const objects = linked
    .filter((o) => o.startsWith(join(build, 'libraries', name) + '/'))
    .map((o) => {
      const at = `${ARDUINO}/build/${relative(build, o)}`;
      files.set(at, strip(o));
      return at;
    });
  return { name, header, include, objects };
});

// 3. Pack them, sorted, so the same inputs give the same bytes.
const index: [string, number, number][] = [];
const chunks: Buffer[] = [];
let offset = 0;
for (const [path, data] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
  index.push([path, offset, data.length]);
  chunks.push(data);
  offset += data.length;
}
const sysroot = Buffer.concat(chunks);
writeFileSync(join(outDir, 'sysroot.bin'), sysroot);

const tool = (file: string) => {
  const path = join(root, 'public', 'compiler', file);
  if (!existsSync(path)) throw new Error(`${file} is missing: run tools/compiler/build.sh first.`);
  const data = readFileSync(path);
  return { file, bytes: data.length, sha256: sha256(data) };
};
const manifest: CompilerManifest = {
  toolchain: `avr-gcc ${TOOLCHAIN}`,
  emsdk: EMSDK,
  core: `arduino:avr@${CORE_VERSION}`,
  flags: STEP_FLAGS,
  tools: {
    cc1plus: { js: tool('cc1plus.js'), wasm: tool('cc1plus.wasm') },
    as: { js: tool('as.js'), wasm: tool('as.wasm') },
    ld: { js: tool('ld.js'), wasm: tool('ld.wasm') },
  },
  sysroot: { file: 'sysroot.bin', bytes: sysroot.length, sha256: sha256(sysroot), files: index },
  libraries,
};
// What the compiler is made of and under which licences, for the licences page. Every text is
// from the component's own source (copied by tools/compiler/build.sh) or files.
const licenceText = (file: string) => {
  const path = join(root, 'public', 'compiler', 'licences', file);
  if (!existsSync(path))
    throw new Error(`licences/${file} is missing: run tools/compiler/build.sh.`);
  return { file, text: readFileSync(path, 'utf8') };
};
// avr-libc carries its licence at the top of every header it ships.
const avrLibc = readFileSync(join(gcc, 'avr', 'include', 'stdlib.h'), 'utf8');
const avrLibcLicence = avrLibc.slice(avrLibc.indexOf('/*') + 2, avrLibc.indexOf('*/')).trim();
const licences = [
  {
    name: 'GCC',
    version: '7.3.0 with Arduino’s patches (cc1plus, libgcc)',
    license: 'GPL-3.0-or-later; libgcc with the GCC Runtime Library Exception 3.1',
    repository: 'https://ftp.gnu.org/gnu/gcc/gcc-7.3.0/',
    texts: [licenceText('GPL-3.0.txt'), licenceText('GCC-runtime-exception-3.1.txt')],
  },
  {
    name: 'GNU Binutils',
    version: '2.26, Atmel AVR toolchain 3.6.1 (as, ld)',
    license: 'GPL-3.0-or-later',
    repository: 'https://downloads.arduino.cc/tools/opensource/Atmel-AVR-GNU-Toolchain/3.6.1/',
    texts: [licenceText('GPL-3.0.txt')],
  },
  ...[
    ['GMP', '5.0.2', 'https://ftp.gnu.org/gnu/gmp/'],
    ['MPFR', '3.1.0', 'https://ftp.gnu.org/gnu/mpfr/'],
    ['MPC', '1.0.3', 'https://ftp.gnu.org/gnu/mpc/'],
  ].map(([name, version, repository]) => ({
    name: name!,
    version: `${version!} (inside cc1plus)`,
    license: 'LGPL-3.0-or-later',
    repository,
    texts: [licenceText('LGPL-3.0.txt'), licenceText('GPL-3.0.txt')],
  })),
  {
    name: 'avr-libc',
    version: '2.0.0, Atmel AVR toolchain 3.6.1 (headers and libraries)',
    license: 'BSD-3-Clause',
    repository: 'https://github.com/avrdudes/avr-libc',
    texts: [{ file: 'stdlib.h (the same notice heads every file)', text: avrLibcLicence }],
  },
  {
    name: 'Arduino AVR core',
    version: `${CORE_VERSION} (core, SPI, Wire, EEPROM, SoftwareSerial)`,
    license: 'LGPL-2.1-or-later',
    repository: 'https://github.com/arduino/ArduinoCore-avr',
    texts: [licenceText('LGPL-2.1.txt')],
  },
  {
    name: 'Emscripten',
    version: `${EMSDK} (the tools’ JavaScript runtime)`,
    license: 'MIT OR NCSA',
    repository: 'https://github.com/emscripten-core/emscripten',
    texts: [licenceText('emscripten-LICENSE.txt')],
  },
];
writeFileSync(join(outDir, 'licences.json'), `${JSON.stringify(licences)}\n`);

const manifestPath = join(root, 'public', 'compiler', 'manifest.json');
const text = `${JSON.stringify(manifest, null, 2)}\n`;
console.log(
  `${index.length} files, ${(sysroot.length / 1024).toFixed(0)} KB; libraries: ${libraries
    .map((l) => `${l.name} (${l.objects.length} objects)`)
    .join(', ')}`,
);

if (check) {
  const committed = existsSync(manifestPath) ? readFileSync(manifestPath, 'utf8') : '';
  if (committed !== text) {
    console.error('The rebuilt sysroot or tools differ from public/compiler/manifest.json.');
    process.exit(1);
  }
  console.log('Committed compiler sysroot and manifest match a fresh build.');
} else {
  writeFileSync(manifestPath, text);
  console.log(
    `Wrote ${relative(root, manifestPath)} and sysroot.bin (${statSync(join(outDir, 'sysroot.bin')).size} bytes).`,
  );
}

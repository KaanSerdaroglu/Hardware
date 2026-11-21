/**
 * Compiles the demo sketches in content/sketches/ with the pinned Arduino toolchain and writes
 * public/sketches/<id>.hex plus content/sketches/manifest.json (hashes and tool versions).
 *
 *   npm run build:sketches            # compile and write the files
 *   npm run build:sketches -- --check # compile into a temporary folder and compare (CI)
 *
 * Needs tools/sketches/setup-arduino.sh to have run once.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { hexDataBytes } from '../app/lib/sim/hex';
import type { SketchManifest } from '../app/schemas';

const FQBN = 'arduino:avr:uno';
const root = resolve(import.meta.dirname, '..');
const home = join(root, 'tools', '.cache', 'arduino');
const cli = join(home, 'bin', 'arduino-cli');
const env = {
  ...process.env,
  ARDUINO_DIRECTORIES_DATA: join(home, 'data'),
  ARDUINO_DIRECTORIES_DOWNLOADS: join(home, 'staging'),
  ARDUINO_DIRECTORIES_USER: join(home, 'user'),
  ARDUINO_UPDATER_ENABLE_NOTIFICATION: 'false',
};
const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
/**
 * Compiled with -Og instead of Arduino's usual -Os, and without link-time optimisation, so each
 * line of a sketch keeps its own instructions and line-by-line stepping follows the source.
 * Every build starts clean, so a cached core built with other flags can't change the result.
 */
const STEP_FLAGS = '-Og -fno-lto';
const BUILD_PROPERTIES = [
  'compiler.c.extra_flags',
  'compiler.cpp.extra_flags',
  'compiler.c.elf.extra_flags',
].flatMap((key) => ['--build-property', `${key}=${STEP_FLAGS}`]);
const objdump = () => {
  const tools = join(home, 'data', 'packages', 'arduino', 'tools', 'avr-gcc');
  const version = readdirSync(tools)[0];
  return join(tools, version!, 'bin', 'avr-objdump');
};

/** [byte address, line] for every line-table row of the sketch's own .ino, from the .elf. */
function lineMap(elf: string, ino: string): [number, number][] {
  const table = execFileSync(objdump(), ['--dwarf=decodedline', elf], { encoding: 'utf8' });
  const rows = new Map<number, number>();
  for (const line of table.split('\n')) {
    const m = /^(\S+)\s+(\d+)\s+(0x[0-9a-f]+)/.exec(line.trim());
    if (m && m[1] === ino) rows.set(parseInt(m[3]!, 16), Number(m[2]));
  }
  return [...rows].sort((a, b) => a[0] - b[0]);
}
const run = (...args: string[]) => execFileSync(cli, args, { env, encoding: 'utf8' });

if (!existsSync(cli)) {
  console.error('arduino-cli is missing: run tools/sketches/setup-arduino.sh first.');
  process.exit(1);
}

const check = process.argv.includes('--check');
const sketchesDir = join(root, 'content', 'sketches');
const outDir = check ? mkdtempSync(join(tmpdir(), 'sketches-')) : join(root, 'public', 'sketches');
mkdirSync(outDir, { recursive: true });

const cliVersion = /Version: (\S+)/.exec(run('version'))?.[1] ?? 'unknown';
const cores = JSON.parse(run('core', 'list', '--format', 'json')) as {
  platforms?: { id: string; installed_version?: string }[];
};
const avr = cores.platforms?.find((p) => p.id === 'arduino:avr');
const manifest: SketchManifest = {
  fqbn: FQBN,
  flags: STEP_FLAGS,
  arduinoCli: cliVersion,
  core: `arduino:avr@${avr?.installed_version ?? 'unknown'}`,
  sketches: [],
};

for (const id of readdirSync(sketchesDir).sort()) {
  const source = join(sketchesDir, id, `${id}.ino`);
  if (!existsSync(source)) continue;
  const build = mkdtempSync(join(tmpdir(), `build-${id}-`));
  run(
    'compile',
    '--clean',
    '--fqbn',
    FQBN,
    '--output-dir',
    build,
    '--warnings',
    'all',
    ...BUILD_PROPERTIES,
    join(sketchesDir, id),
  );
  const hex = readFileSync(join(build, `${id}.ino.hex`));
  writeFileSync(join(outDir, `${id}.hex`), hex);
  manifest.sketches.push({
    id,
    hex: `sketches/${id}.hex`,
    sha256: sha256(hex),
    sourceSha256: sha256(readFileSync(source)),
    bytes: hexDataBytes(hex.toString('utf8')),
    lines: lineMap(join(build, `${id}.ino.elf`), `${id}.ino`),
  });
  console.log(`${id}: ${manifest.sketches.at(-1)!.bytes} bytes`);
}

const manifestPath = join(sketchesDir, 'manifest.json');
if (check) {
  const committed = JSON.parse(readFileSync(manifestPath, 'utf8')) as SketchManifest;
  const problems = manifest.sketches.flatMap((s) => {
    const c = committed.sketches.find((x) => x.id === s.id);
    return !c
      ? [`${s.id}: not in the committed manifest`]
      : c.sha256 !== s.sha256
        ? [`${s.id}: rebuilt .hex differs from the committed one`]
        : JSON.stringify(c.lines) !== JSON.stringify(s.lines)
          ? [`${s.id}: rebuilt line map differs from the committed one`]
          : [];
  });
  if (committed.core !== manifest.core || committed.arduinoCli !== manifest.arduinoCli)
    problems.push(
      `toolchain differs: committed ${committed.arduinoCli} ${committed.core}, here ${manifest.arduinoCli} ${manifest.core}`,
    );
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log('Committed sketches match a fresh build.');
} else {
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(
    `Wrote ${manifest.sketches.length} sketches with ${manifest.arduinoCli}, ${manifest.core}.`,
  );
}

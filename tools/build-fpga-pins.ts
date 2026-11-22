/**
 * Writes app/lib/fpga/hx1k-tq144.json: which package pin of an iCE40 HX1K in the TQ144 package
 * (Lattice's iCEstick) each I/O site of the die is. nextpnr names placed I/O by site
 * ("X0/Y12/io1"); the FPGA view shows package pins. The table comes from nextpnr itself, with the
 * pinned @yowasp/nextpnr-ice40 and its chip database: a one-pin design is constrained to each
 * package pin in turn, and the site nextpnr puts it on is recorded. Pins that aren't user I/O
 * (power, configuration) are refused by nextpnr and left out.
 *
 *   npm run build:fpga-pins             # write the table
 *   npm run build:fpga-pins -- --check  # rebuild and compare
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runYosys } from '@yowasp/yosys';
import { runNextpnrIce40 } from '@yowasp/nextpnr-ice40';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'app', 'lib', 'fpga', 'hx1k-tq144.json');
const check = process.argv.includes('--check');
const dec = new TextDecoder();
const text = (v: unknown) => (typeof v === 'string' ? v : dec.decode(v as Uint8Array));
const quiet = { stdout: () => {}, stderr: () => {} };

const synth = (await runYosys(
  ['-q', '-p', 'read_verilog top.v; synth_ice40 -top top -json out.json'],
  { 'top.v': 'module top(input a, output y); assign y = a; endmodule\n' },
  quiet,
)) as Record<string, unknown>;
const json = text(synth['out.json']);

const sites: Record<string, number> = {};
for (let pin = 1; pin <= 144; pin++) {
  try {
    const result = (await runNextpnrIce40(
      [
        '--hx1k',
        '--package',
        'tq144',
        '--json',
        'in.json',
        '--pcf',
        'io.pcf',
        '--pcf-allow-unconstrained',
        '--write',
        'out.json',
      ],
      { 'in.json': json, 'io.pcf': `set_io a ${pin}\n` },
      quiet,
    )) as Record<string, unknown>;
    const placed = JSON.parse(text(result['out.json'])) as {
      modules: Record<string, { cells: Record<string, { attributes: Record<string, string> }> }>;
    };
    const cell = Object.entries(Object.values(placed.modules)[0]!.cells).find(([n]) =>
      n.startsWith('a$'),
    );
    const site = cell?.[1].attributes.NEXTPNR_BEL;
    if (site) sites[site] = pin;
  } catch {
    // Not a user I/O pin of this package.
  }
}

const table = `${JSON.stringify(
  Object.fromEntries(Object.entries(sites).sort((a, b) => a[1] - b[1])),
  null,
  2,
)}\n`;
console.log(`${Object.keys(sites).length} user I/O pins`);
if (check) {
  if (readFileSync(out, 'utf8') !== table) {
    console.error('The HX1K TQ144 pin table differs from a fresh build.');
    process.exit(1);
  }
  console.log('The committed pin table matches.');
} else writeFileSync(out, table);

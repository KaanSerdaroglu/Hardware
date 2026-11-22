/**
 * Builds the Raspberry Pi Pico's 3D board from Raspberry Pi's official design files:
 *
 *   public/models/raspberry-pi-pico.glb               one mesh per part (and the board itself),
 *                                                     from the official STEP model
 *   content/boards/raspberry-pi-pico/board.json       the board in the app's format (as for the
 *                                                     Uno): outline, parts with their positions and
 *                                                     sizes, the pin pads, nets and chip pin names
 *
 * The STEP model (Pico-R3-step.zip) holds the board and its larger parts, named by maker; each is
 * matched to its reference designator from the official BOM. The pins are the not-fitted header
 * footprints J0 (40 pins) and J2 (3 debug pins) of the schematic, at the hole centres found in the
 * model's board (2.54 mm pitch, as Pico datasheet section 2 states). Nets come from the schematic
 * (Pico datasheet Appendix B) and are limited to what its text states.
 *
 *   npm run build:pico-board            # needs tools/.cache/pico/x/step/Pico-R3.step (see setup-pico)
 *   npm run build:pico-board -- --check
 *
 * Coordinates: board millimetres with the origin at the lower-left corner and the USB end at the
 * top (y = 51), seen from the component side. The STEP model has x across, y up from the board,
 * and the board along -z, so board y = -z.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { BoardGeometrySchema, type BoardGeometry } from '../app/schemas';

const root = resolve(import.meta.dirname, '..');
const stepFile = join(root, 'tools', '.cache', 'pico', 'x', 'step', 'Pico-R3.step');
const STEP_SHA256 = 'ea5c693afee3de73e9fcaab1892a5ed44bf789438b9b1e5906e9c4f9859cab8b';
const check = process.argv.includes('--check');

/** Which STEP solids make each part, by their order in the model, with BOM data. */
const PARTS: { refdes: string; meshes: number[]; value: string }[] = [
  { refdes: 'J1', meshes: [1, 2, 3, 4, 5], value: '690-005-298-486' },
  { refdes: 'SW1', meshes: [6], value: 'TP-1221U-K9K5325' },
  { refdes: 'U1', meshes: [7], value: 'RP2040' },
  { refdes: 'D2', meshes: [8], value: 'Green' },
  { refdes: 'D1', meshes: [9], value: 'MBR120VLSFT1G' },
  { refdes: 'L1', meshes: [10], value: '2u2' },
  { refdes: 'C1', meshes: [11], value: '47u' },
  { refdes: 'C2', meshes: [12], value: '47u' },
  { refdes: 'U2', meshes: [13], value: 'RT6150B-33GQW' },
  { refdes: 'Q1', meshes: [14], value: 'DMG1012T' },
  { refdes: 'X1', meshes: [15], value: '12MHz' },
  { refdes: 'U3', meshes: [16], value: 'W25Q16JVUXIQ' },
];
/** The model's solid names, checked so a changed model can't be matched up wrongly. */
const SOLID_NAMES: Record<number, RegExp> = {
  0: /BOARD/,
  6: /SWITCH/,
  7: /MICROCONTROLLER/,
  8: /LED/,
  9: /ONSEMI/,
  10: /BOURNS/,
  11: /MURATA/,
  12: /MURATA/,
  13: /RICHTEK/,
  14: /DIODES/,
  15: /AEL/,
  16: /WINBOND/,
};

const W = 21;
const H = 51;
const PITCH = 2.54;
/** Hole centres measured in the official model: 1.61 mm from the long edges, 1.37 mm from the ends. */
const COL_X = [1.61, 19.39];
const FIRST_Y = 49.63;
/** Debug pads (SWCLK, GND, SWDIO, left to right) 1.6 mm from the bottom edge. */
const DEBUG = [7.96, 10.5, 13.04].map((x) => [x, 1.6] as const);

/** Pico datasheet Figure 2 / the pinout drawing: the label of each of the 40 pins. */
const J0_LABELS = [
  'GP0', 'GP1', 'GND', 'GP2', 'GP3', 'GP4', 'GP5', 'GND', 'GP6', 'GP7',
  'GP8', 'GP9', 'GND', 'GP10', 'GP11', 'GP12', 'GP13', 'GND', 'GP14', 'GP15',
  'GP16', 'GP17', 'GND', 'GP18', 'GP19', 'GP20', 'GP21', 'GND', 'GP22', 'RUN',
  'GP26', 'GP27', 'AGND', 'GP28', 'ADC_VREF', '3V3(OUT)', '3V3_EN', 'GND', 'VSYS', 'VBUS',
]; // prettier-ignore

/** RP2040 pin numbers from the schematic's U1 symbol (QFN-56). */
const U1_PINS: Record<string, string> = {
  '1': 'IOVDD', '2': 'GPIO0', '3': 'GPIO1', '4': 'GPIO2', '5': 'GPIO3', '6': 'GPIO4', '7': 'GPIO5',
  '8': 'GPIO6', '9': 'GPIO7', '10': 'IOVDD', '11': 'GPIO8', '12': 'GPIO9', '13': 'GPIO10',
  '14': 'GPIO11', '15': 'GPIO12', '16': 'GPIO13', '17': 'GPIO14', '18': 'GPIO15', '19': 'TESTEN',
  '20': 'XIN', '21': 'XOUT', '22': 'IOVDD', '23': 'DVDD', '24': 'SWCLK', '25': 'SWDIO', '26': 'RUN',
  '27': 'GPIO16', '28': 'GPIO17', '29': 'GPIO18', '30': 'GPIO19', '31': 'GPIO20', '32': 'GPIO21',
  '33': 'IOVDD', '34': 'GPIO22', '35': 'GPIO23', '36': 'GPIO24', '37': 'GPIO25',
  '38': 'GPIO26_ADC0', '39': 'GPIO27_ADC1', '40': 'GPIO28_ADC2', '41': 'GPIO29_ADC3', '42': 'IOVDD',
  '43': 'ADC_AVDD', '44': 'VREG_VIN', '45': 'VREG_VOUT', '46': 'USB_DM', '47': 'USB_DP',
  '48': 'USB_VDD', '49': 'IOVDD', '50': 'DVDD', '51': 'QSPI_SD3', '52': 'QSPI_SCLK',
  '53': 'QSPI_SD0', '54': 'QSPI_SD2', '55': 'QSPI_SD1', '56': 'QSPI_SS', '57': 'GND',
}; // prettier-ignore
/** U2 (RT6150B) and U3 (W25Q16) pins from the schematic. */
const U2_PINS = { '1': 'VOUT', '2': 'LX2', '3': 'GND', '4': 'LX1', '5': 'VIN', '6': 'EN', '7': 'PS', '8': 'VINA', '9': 'GND', '10': 'FB', '11': 'GND_PAD' }; // prettier-ignore
const U3_PINS = { '1': 'CS', '2': 'DO_IO1', '3': 'WP_IO2', '4': 'GND', '5': 'DI_IO0', '6': 'CLK', '7': 'HOLD_IO3', '8': 'VCC', '9': 'PAD' }; // prettier-ignore

function nets(): BoardGeometry['nets'] {
  const out: BoardGeometry['nets'] = [];
  const u1ByName = new Map(Object.entries(U1_PINS).map(([n, name]) => [name, n]));
  // GPIO0-22 and 26-28 go "straight out to Pico header pins" (Pico datasheet 4.2).
  J0_LABELS.forEach((label, i) => {
    const m = /^GP(\d+)$/.exec(label);
    if (!m) return;
    const gpio = Number(m[1]);
    const name = gpio >= 26 ? `GPIO${gpio}_ADC${gpio - 26}` : `GPIO${gpio}`;
    out.push({ name: `GPIO${gpio}`, pads: [`J0.${i + 1}`, `U1.${u1ByName.get(name)}`] });
  });
  out.push({ name: 'RUN', pads: ['J0.30', 'U1.26'] });
  out.push({ name: 'SWCLK', pads: ['J2.1', 'U1.24'] });
  out.push({ name: 'SWDIO', pads: ['J2.3', 'U1.25'] });
  // "VBUS is the micro-USB input voltage, connected to micro-USB port pin 1" (datasheet 2.1).
  out.push({ name: 'VBUS', pads: ['J0.40', 'J1.1'] });
  // "3V3_EN connects to the on-board SMPS enable pin" (datasheet 2.1): U2's EN, pin 6.
  out.push({ name: '3V3_EN', pads: ['J0.37', 'U2.6'] });
  const gnd = J0_LABELS.flatMap((l, i) => (l === 'GND' ? [`J0.${i + 1}`] : []));
  out.push({ name: 'GND', pads: [...gnd, 'J2.2', 'U1.57', 'U2.3', 'U3.4'] });
  return out;
}

// ---- STEP to meshes ----

type Mesh = { positions: Float32Array; normals: Float32Array; indices: Uint32Array };

async function readStep(): Promise<{ name: string; mesh: Mesh }[]> {
  const data = readFileSync(stepFile);
  const hash = createHash('sha256').update(data).digest('hex');
  if (hash !== STEP_SHA256)
    throw new Error(`Pico-R3.step does not match the pinned SHA-256 (${hash})`);
  const require = createRequire(import.meta.url);
  const occt = await (
    require('occt-import-js') as () => Promise<{
      ReadStepFile(
        d: Uint8Array,
        p: object,
      ): {
        success: boolean;
        meshes: {
          name: string;
          attributes: { position: { array: number[] }; normal?: { array: number[] } };
          index: { array: number[] };
        }[];
      };
    }>
  )();
  const result = occt.ReadStepFile(new Uint8Array(data), {
    linearUnit: 'millimeter',
    linearDeflectionType: 'absolute_value',
    linearDeflection: 0.02,
    angularDeflection: 0.35,
  });
  if (!result.success) throw new Error('could not read the STEP model');
  return result.meshes.map((m) => ({
    name: m.name,
    mesh: {
      positions: Float32Array.from(m.attributes.position.array),
      normals: Float32Array.from(m.attributes.normal?.array ?? []),
      indices: Uint32Array.from(m.index.array),
    },
  }));
}

/** Board coordinates (x, y) and height above the board's top of a STEP point. */
const toBoard = (x: number, y: number, z: number): [number, number, number] => [x, -z, y - 0.5];

function bounds(meshes: Mesh[]) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes)
    for (let i = 0; i < m.positions.length; i += 3) {
      const p = toBoard(m.positions[i]!, m.positions[i + 1]!, m.positions[i + 2]!);
      for (let a = 0; a < 3; a++) {
        min[a] = Math.min(min[a]!, p[a]!);
        max[a] = Math.max(max[a]!, p[a]!);
      }
    }
  return { min, max };
}

/**
 * Merges a part's solids into one mesh in the part's own frame as the 3D scene draws it: x
 * across, y up from the board's top, z = -(board y), centred on the part.
 */
function localMesh(meshes: Mesh[], cx: number, cy: number): Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (const m of meshes) {
    const base = positions.length / 3;
    for (let i = 0; i < m.positions.length; i += 3) {
      const [bx, by, h] = toBoard(m.positions[i]!, m.positions[i + 1]!, m.positions[i + 2]!);
      positions.push(round(bx - cx), round(h), round(-(by - cy)));
      // STEP y up and z become scene y up and z: the normal keeps its direction.
      normals.push(m.normals[i] ?? 0, m.normals[i + 1] ?? 1, m.normals[i + 2] ?? 0);
    }
    for (const j of m.indices) indices.push(base + j);
  }
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    indices: Uint32Array.from(indices),
  };
}
const round = (v: number) => Math.round(v * 1e4) / 1e4;

/** A minimal binary glTF 2.0: one node and one mesh per part, positions, normals and indices. */
function glb(parts: { name: string; mesh: Mesh }[]): Buffer {
  const chunks: Buffer[] = [];
  let offset = 0;
  const bufferViews: object[] = [];
  const accessors: object[] = [];
  const meshes: object[] = [];
  const nodes: object[] = [];
  const add = (data: Float32Array | Uint32Array, target: number) => {
    const buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, target });
    chunks.push(buf);
    offset += buf.length;
    const pad = (4 - (offset % 4)) % 4;
    if (pad) {
      chunks.push(Buffer.alloc(pad));
      offset += pad;
    }
    return bufferViews.length - 1;
  };
  for (const { name, mesh } of parts) {
    const pv = add(mesh.positions, 34962);
    const nv = add(mesh.normals, 34962);
    const iv = add(mesh.indices, 34963);
    const { min, max } = (() => {
      const mn = [Infinity, Infinity, Infinity];
      const mx = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < mesh.positions.length; i += 3)
        for (let a = 0; a < 3; a++) {
          mn[a] = Math.min(mn[a]!, mesh.positions[i + a]!);
          mx[a] = Math.max(mx[a]!, mesh.positions[i + a]!);
        }
      return { min: mn, max: mx };
    })();
    const count = mesh.positions.length / 3;
    accessors.push({ bufferView: pv, componentType: 5126, count, type: 'VEC3', min, max });
    accessors.push({ bufferView: nv, componentType: 5126, count, type: 'VEC3' });
    accessors.push({
      bufferView: iv,
      componentType: 5125,
      count: mesh.indices.length,
      type: 'SCALAR',
    });
    const a = accessors.length;
    meshes.push({
      name,
      primitives: [{ attributes: { POSITION: a - 3, NORMAL: a - 2 }, indices: a - 1 }],
    });
    nodes.push({ name, mesh: meshes.length - 1 });
  }
  const bin = Buffer.concat(chunks);
  const json = {
    asset: {
      version: '2.0',
      generator: 'Hardware Explorer tools/build-pico-board.ts',
      copyright:
        'Raspberry Pi Pico design files (Pico-R3-step.zip), made available openly by Raspberry Pi',
    },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength: bin.length }],
  };
  let jsonBuf = Buffer.from(JSON.stringify(json));
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + bin.length, 8);
  const chunk = (type: number, data: Buffer) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(data.length, 0);
    h.writeUInt32LE(type, 4);
    return Buffer.concat([h, data]);
  };
  return Buffer.concat([header, chunk(0x4e4f534a, jsonBuf), chunk(0x004e4942, bin)]);
}

if (!existsSync(stepFile)) {
  console.error(`${stepFile} is missing: run tools/pico/setup-pico.sh.`);
  process.exit(1);
}
const solids = await readStep();
for (const [i, re] of Object.entries(SOLID_NAMES))
  if (!re.test(solids[Number(i)]?.name ?? ''))
    throw new Error(`solid ${i} is "${solids[Number(i)]?.name}", expected ${re}`);

const modelParts: { name: string; mesh: Mesh }[] = [
  { name: 'BOARD', mesh: localMesh([solids[0]!.mesh], W / 2, H / 2) },
];
const geometryParts: BoardGeometry['parts'] = PARTS.map((p) => {
  const meshes = p.meshes.map((i) => solids[i]!.mesh);
  const { min, max } = bounds(meshes);
  const cx = round((min[0]! + max[0]!) / 2);
  const cy = round((min[1]! + max[1]!) / 2);
  modelParts.push({ name: p.refdes, mesh: localMesh(meshes, cx, cy) });
  const hw = round((max[0]! - min[0]!) / 2);
  const hd = round((max[1]! - min[1]!) / 2);
  return {
    refdes: p.refdes,
    value: p.value,
    package: 'STEP',
    x: cx,
    y: cy,
    rot: 0,
    side: 'top' as const,
    bounds: [-hw, -hd, hw, hd] as [number, number, number, number],
    pads: [],
  };
});
// The pins: J0's 40 holes and J2's 3 debug pads, as through-hole pads around the board's centre.
const th = (name: string, x: number, y: number) => ({
  kind: 'th' as const,
  name,
  x: round(x - W / 2),
  y: round(y - H / 2),
  drill: 1,
  diameter: 1.6,
  shape: 'round' as const,
  rot: 0,
});
geometryParts.push({
  refdes: 'J0',
  value: 'CON_PICO_40W',
  package: 'PICO-PINS',
  x: W / 2,
  y: H / 2,
  rot: 0,
  side: 'top',
  bounds: [-W / 2, -H / 2, W / 2, H / 2],
  pads: J0_LABELS.map((_, i) =>
    i < 20
      ? th(String(i + 1), COL_X[0]!, FIRST_Y - i * PITCH)
      : th(String(i + 1), COL_X[1]!, FIRST_Y - (39 - i) * PITCH),
  ),
});
geometryParts.push({
  refdes: 'J2',
  value: 'CON_PICO_3W',
  package: 'PICO-PINS',
  x: W / 2,
  y: H / 2,
  rot: 0,
  side: 'top',
  bounds: [-W / 2, -H / 2, W / 2, H / 2],
  pads: DEBUG.map(([x, y], i) => th(String(i + 1), x, y)),
});

const geometry = BoardGeometrySchema.parse({
  id: 'raspberry-pi-pico',
  source: {
    file: 'Pico-R3.step and RPI-PICO-R3-PUBLIC-SCHEMATIC.pdf (Raspberry Pi Pico design files)',
    license: 'Made available openly, with no limitations (the design files’ LICENSE.txt)',
    attribution: '3D model and schematic of the Raspberry Pi Pico Rev3 by Raspberry Pi',
  },
  thickness: 1,
  outline: [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H],
  ],
  holes: [],
  traces: { top: [], bottom: [] },
  vias: [],
  silkLines: [],
  silkText: [],
  parts: geometryParts,
  nets: nets(),
  pinNames: { U1: U1_PINS, U2: U2_PINS, U3: U3_PINS },
  model: { file: 'models/raspberry-pi-pico.glb', soldermask: '#1f7a3d' },
});

const glbBytes = glb(modelParts);
const geometryText = `${JSON.stringify(geometry)}\n`;
const glbPath = join(root, 'public', 'models', 'raspberry-pi-pico.glb');
const geometryPath = join(root, 'content', 'boards', 'raspberry-pi-pico', 'board.json');
if (check) {
  const same =
    existsSync(glbPath) &&
    readFileSync(glbPath).equals(glbBytes) &&
    readFileSync(geometryPath, 'utf8') === geometryText;
  if (!same) {
    console.error('The Pico board files differ from a fresh build.');
    process.exit(1);
  }
  console.log('Committed Pico board files match a fresh build.');
} else {
  writeFileSync(glbPath, glbBytes);
  writeFileSync(geometryPath, geometryText);
  console.log(
    `Wrote ${modelParts.length} meshes (${(glbBytes.length / 1024).toFixed(0)} KB) and ${geometry.parts.length} parts.`,
  );
}

/**
 * Converts an Eagle .brd file into the compact board JSON the 3D explorer draws.
 *
 *   npm run build:board
 *
 * Input:  tools/sources/arduino-uno-rev3e/UNO-TH_Rev3e.brd (Arduino, CC BY-SA 4.0)
 * Output: content/boards/arduino-uno/board.json
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { BoardGeometrySchema, type BoardGeometry, type Pad } from '../app/schemas';

type XmlNode = Record<string, unknown>;
type Wire = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  layer: number;
  curve?: number;
};

const SOURCE = 'tools/sources/arduino-uno-rev3e/UNO-TH_Rev3e.brd';
const SCHEMATIC = 'tools/sources/arduino-uno-rev3e/UNO-TH_Rev3e.sch';
/** Chips whose pin names are copied from the schematic. */
const NAMED_PIN_PARTS = ['ZU4', 'U3'];
const OUT = 'content/boards/arduino-uno/board.json';

/** Parts that exist in the CAD file but are not physical components. */
const SKIP_PARTS = /^(FRAME\d*|FD\d+)$/;
/**
 * Packages that are not physical components: bare test pads on the bottom copper used by
 * Arduino's production tester, plus the CAD origin marker.
 */
const SKIP_PACKAGES = new Set(['TP-SP']);
/**
 * Silkscreen text left out of the model: credits, the web address and the product's
 * trademarked name and logo. Pin labels and other functional markings are kept.
 */
const SKIP_TEXT =
  /^(Arduino|UNO|TM|www\.arduino\.cc|MADE IN|ITALY|designed by|tinker it|M\.Banzi|D\.Cuartielles|D\.Mellis|G\.Martino|T\.Igoe)$/;

const LAYER = { top: 1, bottom: 16, dimension: 20, tPlace: 21, tNames: 25, tDocu: 51 };

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  parseAttributeValue: false,
  parseTagValue: false,
  // Only elements become arrays; attributes such as element.package stay strings.
  isArray: (name, _path, _leaf, isAttribute) =>
    !isAttribute &&
    [
      'wire',
      'smd',
      'pad',
      'element',
      'library',
      'package',
      'signal',
      'via',
      'text',
      'hole',
      'rectangle',
      'circle',
      'polygon',
      'vertex',
      'attribute',
    ].includes(name),
});

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Reads wires with numeric fields (attributes arrive as strings). */
const wiresOf = (node: unknown): Wire[] =>
  arr<XmlNode>(node).map((w) => ({
    x1: Number(w.x1),
    y1: Number(w.y1),
    x2: Number(w.x2),
    y2: Number(w.y2),
    width: Number(w.width),
    layer: Number(w.layer),
    curve: w.curve === undefined ? undefined : Number(w.curve),
  }));
const arr = <T>(v: unknown): T[] =>
  Array.isArray(v) ? (v as T[]) : v === undefined ? [] : [v as T];

/** Eagle rotation strings look like "R90", "MR180" or "SR45". */
function parseRot(rot: unknown): { angle: number; mirror: boolean } {
  const s = typeof rot === 'string' ? rot : '';
  const m = /^(S?)(M?)R(-?[\d.]+)$/.exec(s);
  return m ? { angle: Number(m[3]), mirror: m[2] === 'M' } : { angle: 0, mirror: false };
}

/** Points along an Eagle arc wire (curve = included angle in degrees, counter-clockwise). */
function arcPoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  curveDeg: number,
  step = 15,
): [number, number][] {
  const theta = (curveDeg * Math.PI) / 180;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const chord = Math.hypot(dx, dy);
  const r = chord / (2 * Math.sin(Math.abs(theta) / 2));
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const d = Math.sqrt(Math.max(r * r - (chord / 2) ** 2, 0));
  const sign = theta > 0 ? 1 : -1;
  const cx = mx - (sign * d * dy) / chord;
  const cy = my + (sign * d * dx) / chord;
  const a1 = Math.atan2(y1 - cy, x1 - cx);
  const n = Math.max(2, Math.ceil(Math.abs(curveDeg) / step));
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = a1 + (theta * i) / n;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

/** Breaks a wire (straight or curved) into straight segments. */
function wireSegments(w: Wire): [number, number, number, number][] {
  if (!w.curve) return [[w.x1, w.y1, w.x2, w.y2]];
  const pts = arcPoints(w.x1, w.y1, w.x2, w.y2, w.curve);
  return pts.slice(1).map((p, i) => [pts[i]![0], pts[i]![1], p[0], p[1]]);
}

function transform(
  x: number,
  y: number,
  el: { x: number; y: number; angle: number; mirror: boolean },
) {
  const lx = el.mirror ? -x : x;
  const a = (el.angle * Math.PI) / 180;
  return [
    el.x + lx * Math.cos(a) - y * Math.sin(a),
    el.y + lx * Math.sin(a) + y * Math.cos(a),
  ] as const;
}

/** Pin names (e.g. "(SCK)PB5" for pad 19) of selected chips, from the schematic's device library. */
function readPinNames(): Record<string, Record<string, string>> {
  const doc = parser.parse(readFileSync(resolve(SCHEMATIC), 'utf8')) as XmlNode;
  const sch = ((doc.eagle as XmlNode).drawing as XmlNode).schematic as XmlNode;
  const libs = arr<XmlNode>((sch.libraries as XmlNode).library);
  const out: Record<string, Record<string, string>> = {};
  for (const part of arr<XmlNode>((sch.parts as XmlNode).part)) {
    const name = String(part.name);
    if (!NAMED_PIN_PARTS.includes(name)) continue;
    // A schematic can hold several copies of a library, so search all of them.
    const ds = libs
      .filter((l) => l.name === part.library)
      .flatMap((l) => arr<XmlNode>((l.devicesets as XmlNode | undefined)?.deviceset))
      .find(
        (d) =>
          d.name === part.deviceset &&
          arr<XmlNode>((d.devices as XmlNode | undefined)?.device).some(
            (v) => String(v.name ?? '') === String(part.device ?? ''),
          ),
      );
    const dev = arr<XmlNode>((ds?.devices as XmlNode | undefined)?.device).find(
      (d) => String(d.name ?? '') === String(part.device ?? ''),
    );
    if (!dev) throw new Error(`device for ${name} not found in the schematic`);
    out[name] = {};
    for (const c of arr<XmlNode>((dev.connects as XmlNode).connect)) {
      for (const pad of String(c.pad).split(' ')) out[name][pad] = String(c.pin);
    }
  }
  return out;
}

function main() {
  const doc = parser.parse(readFileSync(resolve(SOURCE), 'utf8')) as XmlNode;
  const board = ((doc.eagle as XmlNode).drawing as XmlNode).board as XmlNode;
  const plain = board.plain as XmlNode;

  // Board outline: chain the Dimension-layer wires end to end.
  const dimWires = wiresOf(plain.wire).filter((w) => w.layer === LAYER.dimension);
  const segs = dimWires.map((w) =>
    w.curve
      ? arcPoints(w.x1, w.y1, w.x2, w.y2, w.curve)
      : [[w.x1, w.y1] as [number, number], [w.x2, w.y2] as [number, number]],
  );
  const outline: [number, number][] = [...segs.shift()!];
  const close = (a: [number, number], b: [number, number]) =>
    Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
  while (segs.length) {
    const end = outline[outline.length - 1]!;
    const i = segs.findIndex((s) => close(s[0]!, end) || close(s[s.length - 1]!, end));
    if (i < 0) throw new Error('board outline is not a closed loop');
    const s = segs.splice(i, 1)[0]!;
    const ordered = close(s[0]!, end) ? s : [...s].reverse();
    outline.push(...ordered.slice(1));
  }
  if (close(outline[0]!, outline[outline.length - 1]!)) outline.pop();
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const inside = (x: number, y: number) =>
    x >= Math.min(...xs) && x <= Math.max(...xs) && y >= Math.min(...ys) && y <= Math.max(...ys);

  // Package library lookup
  const packages = new Map<string, XmlNode>();
  for (const lib of arr<XmlNode>((board.libraries as XmlNode).library)) {
    for (const pkg of arr<XmlNode>((lib.packages as XmlNode | undefined)?.package)) {
      packages.set(`${lib.name}/${pkg.name}`, pkg);
    }
  }

  const silkLines: BoardGeometry['silkLines'] = [];
  for (const w of wiresOf(plain.wire).filter((w) => w.layer === LAYER.tPlace)) {
    for (const s of wireSegments(w)) silkLines.push([...s.map(round), round(w.width)] as never);
  }

  const elements = arr<XmlNode>((board.elements as XmlNode).element);
  const skipped = new Set(
    elements
      .filter((el) => SKIP_PARTS.test(String(el.name)) || SKIP_PACKAGES.has(String(el.package)))
      .map((el) => String(el.name)),
  );

  const parts: BoardGeometry['parts'] = [];
  for (const el of elements) {
    const refdes = String(el.name);
    if (skipped.has(refdes)) continue;
    const pkg = packages.get(`${el.library}/${el.package}`);
    if (!pkg) throw new Error(`package ${el.library}/${el.package} not found for ${refdes}`);
    const { angle, mirror } = parseRot(el.rot);
    const place = { x: Number(el.x), y: Number(el.y), angle, mirror };

    const pads: Pad[] = [
      ...arr<XmlNode>(pkg.smd).map((p): Pad => ({
        kind: 'smd',
        name: String(p.name),
        x: round(Number(p.x)),
        y: round(Number(p.y)),
        w: round(Number(p.dx)),
        h: round(Number(p.dy)),
        rot: parseRot(p.rot).angle,
        roundness: Number(p.roundness ?? 0),
      })),
      ...arr<XmlNode>(pkg.pad).map((p): Pad => {
        const drill = Number(p.drill);
        return {
          kind: 'th',
          name: String(p.name),
          x: round(Number(p.x)),
          y: round(Number(p.y)),
          drill: round(drill),
          diameter: round(Number(p.diameter ?? drill * 1.6)),
          shape: (p.shape as 'round') ?? 'round',
          rot: parseRot(p.rot).angle,
        };
      }),
    ];

    // Footprint bounds from documentation and placement drawings, falling back to pads.
    const bx: number[] = [];
    const by: number[] = [];
    for (const w of wiresOf(pkg.wire).filter(
      (w) => w.layer === LAYER.tDocu || w.layer === LAYER.tPlace,
    )) {
      bx.push(w.x1, w.x2);
      by.push(w.y1, w.y2);
    }
    for (const r of arr<XmlNode>(pkg.rectangle).filter((r) => Number(r.layer) === LAYER.tDocu)) {
      bx.push(Number(r.x1), Number(r.x2));
      by.push(Number(r.y1), Number(r.y2));
    }
    for (const p of pads) {
      const half = p.kind === 'smd' ? Math.max(p.w, p.h) / 2 : p.diameter / 2;
      bx.push(p.x - half, p.x + half);
      by.push(p.y - half, p.y + half);
    }
    const bounds: [number, number, number, number] = bx.length
      ? [
          round(Math.min(...bx)),
          round(Math.min(...by)),
          round(Math.max(...bx)),
          round(Math.max(...by)),
        ]
      : [-0.5, -0.5, 0.5, 0.5];

    // Package silkscreen, moved into board coordinates (top side only).
    if (!mirror) {
      for (const w of wiresOf(pkg.wire).filter((w) => w.layer === LAYER.tPlace)) {
        for (const [x1, y1, x2, y2] of wireSegments(w)) {
          const a = transform(x1, y1, place);
          const b = transform(x2, y2, place);
          silkLines.push([round(a[0]), round(a[1]), round(b[0]), round(b[1]), round(w.width)]);
        }
      }
    }

    parts.push({
      refdes,
      value: String(el.value ?? ''),
      package: String(el.package),
      x: round(place.x),
      y: round(place.y),
      rot: angle,
      side: mirror ? 'bottom' : 'top',
      bounds,
      pads,
    });
  }

  const traces: BoardGeometry['traces'] = { top: [], bottom: [] };
  const vias: BoardGeometry['vias'] = [];
  const nets: BoardGeometry['nets'] = [];
  for (const sig of arr<XmlNode>((board.signals as XmlNode).signal)) {
    const pads = arr<XmlNode>(sig.contactref)
      .filter((c) => !skipped.has(String(c.element)))
      .map((c) => `${c.element}.${c.pad}`);
    if (pads.length >= 2) nets.push({ name: String(sig.name), pads });
    for (const w of wiresOf(sig.wire)) {
      const side = w.layer === LAYER.top ? 'top' : w.layer === LAYER.bottom ? 'bottom' : null;
      if (!side) continue;
      for (const s of wireSegments(w))
        traces[side].push([...s.map(round), round(w.width)] as never);
    }
    for (const v of arr<XmlNode>(sig.via))
      vias.push([round(Number(v.x)), round(Number(v.y)), round(Number(v.drill))]);
  }

  const silkText = arr<XmlNode>(plain.text)
    .filter(
      (t) =>
        (Number(t.layer) === LAYER.tPlace || Number(t.layer) === LAYER.tNames) &&
        !parseRot(t.rot).mirror,
    )
    .map((t) => ({
      text: String(t['#text'] ?? '').trim(),
      x: round(Number(t.x)),
      y: round(Number(t.y)),
      size: Number(t.size),
      rot: parseRot(t.rot).angle,
    }))
    .filter((t) => t.text && !SKIP_TEXT.test(t.text) && inside(t.x, t.y));

  const geometry: BoardGeometry = {
    id: 'arduino-uno',
    source: {
      file: 'UNO-TH_Rev3e.brd',
      license: 'CC BY-SA 4.0',
      attribution:
        'Arduino UNO Rev3 reference design by Arduino (arduino.cc), from the official CAD files A000066-cad-files.zip (github.com/arduino/docs-content)',
    },
    thickness: 1.6,
    outline: outline.map(([x, y]) => [round(x), round(y)]),
    holes: arr<XmlNode>(plain.hole).map((h) => ({
      x: Number(h.x),
      y: Number(h.y),
      drill: Number(h.drill),
    })),
    traces,
    vias,
    silkLines,
    silkText,
    parts: parts.sort((a, b) => a.refdes.localeCompare(b.refdes, 'en', { numeric: true })),
    nets: nets.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })),
    pinNames: readPinNames(),
  };

  const checked = BoardGeometrySchema.parse(geometry);
  mkdirSync(dirname(resolve(OUT)), { recursive: true });
  writeFileSync(resolve(OUT), JSON.stringify(checked) + '\n');
  console.log(
    `Wrote ${OUT}: ${checked.parts.length} parts, ${checked.traces.top.length + checked.traces.bottom.length} trace segments, ${checked.silkText.length} labels.`,
  );
}

main();

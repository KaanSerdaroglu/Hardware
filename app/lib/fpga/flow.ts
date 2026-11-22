import pinTable from './hx1k-tq144.json';

/**
 * Putting a logic-lab module on an iCE40 HX1K in the TQ144 package (Lattice's iCEstick): Yosys
 * maps it to the FPGA's logic cells (synth_ice40), nextpnr places and routes it. With no pin
 * constraints, nextpnr picks the pins; the table from tools/build-fpga-pins.ts turns the I/O sites
 * it reports into package pin numbers.
 */
export const DEVICE = {
  family: 'ice40',
  device: '1k',
  name: 'iCE40 HX1K',
  package: 'TQ144',
} as const;

export const ice40Script = (top: string) =>
  `read_verilog -sv top.v; synth_ice40 -top ${top} -json out.json`;

export const NEXTPNR_ARGS = [
  '--hx1k',
  '--package',
  'tq144',
  '--json',
  'in.json',
  '--write',
  'out.json',
  '--report',
  'report.json',
];

/** I/O site ("X0/Y12/io1") → package pin of the HX1K in TQ144. */
export const PIN_OF_SITE = new Map(Object.entries(pinTable as Record<string, number>));

export interface FpgaUse {
  /** nextpnr's name for the resource, e.g. ICESTORM_LC. */
  id: string;
  /** What it is, in words. */
  label: string;
  used: number;
  available: number;
}

export interface FpgaPin {
  /** The module's port, with its bit for buses: "count[2]". */
  port: string;
  pin: number | null;
  site: string;
}

export interface FpgaPlacement {
  use: FpgaUse[];
  /** Highest clock frequency each clock can run at, in MHz. */
  fmax: { clock: string; mhz: number }[];
  pins: FpgaPin[];
  /** nextpnr's placed and routed design, for the viewer. */
  routed: string;
}

const LABELS: Record<string, string> = {
  ICESTORM_LC: 'Logic cells (a 4-input lookup table and a flip-flop each)',
  ICESTORM_RAM: 'Block RAMs (4 kbit each)',
  SB_IO: 'I/O cells (pins)',
  SB_GB: 'Global buffers (clock and reset networks)',
  ICESTORM_PLL: 'PLLs',
  SB_WARMBOOT: 'Warm boot blocks',
};
const ORDER = Object.keys(LABELS);

type Report = {
  utilization: Record<string, { available: number; used: number }>;
  fmax?: Record<string, { achieved: number; constraint: number }>;
};
type Routed = {
  modules: Record<
    string,
    { cells: Record<string, { type: string; attributes: Record<string, string> }> }
  >;
};

/** The summary of a placed design: what it uses, how fast it runs, where its ports went. */
export function readPlacement(reportJson: string, routedJson: string): FpgaPlacement {
  const report = JSON.parse(reportJson) as Report;
  const routed = JSON.parse(routedJson) as Routed;
  const use = Object.entries(report.utilization)
    .filter(([id]) => id in LABELS)
    .sort(([a], [b]) => ORDER.indexOf(a) - ORDER.indexOf(b))
    .map(([id, u]) => ({ id, label: LABELS[id]!, used: u.used, available: u.available }));
  // Clock names look like "clk$SB_IO_IN_$glb_clk": the port is before the first $.
  const fmax = Object.entries(report.fmax ?? {}).map(([clock, f]) => ({
    clock: clock.split('$')[0]!,
    mhz: Math.round(f.achieved * 10) / 10,
  }));
  const cells = Object.values(routed.modules)[0]?.cells ?? {};
  const pins = Object.entries(cells)
    .filter(([, c]) => c.type === 'SB_IO')
    .map(([name, c]) => {
      const site = c.attributes.NEXTPNR_BEL ?? '';
      return { port: name.replace(/\$sb_io$/, ''), pin: PIN_OF_SITE.get(site) ?? null, site };
    })
    .sort((a, b) => a.port.localeCompare(b.port, 'en', { numeric: true }));
  return { use, fmax, pins, routed: routedJson };
}

import { describe, expect, it } from 'vitest';
import { ice40Script, PIN_OF_SITE, readPlacement } from '../../app/lib/fpga/flow';

describe('the FPGA flow', () => {
  it('maps every user I/O site of the HX1K TQ144 to its own package pin', () => {
    const pins = [...PIN_OF_SITE.values()];
    // The HX1K has 96 I/O cells, all bonded out in TQ144.
    expect(pins).toHaveLength(96);
    expect(new Set(pins).size).toBe(96);
    for (const p of pins) {
      expect(p).toBeGreaterThanOrEqual(1);
      expect(p).toBeLessThanOrEqual(144);
    }
    for (const site of PIN_OF_SITE.keys()) expect(site).toMatch(/^X\d+\/Y\d+\/io[01]$/);
  });

  it('synthesises for the named top module', () => {
    expect(ice40Script('counter')).toBe(
      'read_verilog -sv top.v; synth_ice40 -top counter -json out.json',
    );
  });

  it('reads what nextpnr used, how fast it runs and where each port went', () => {
    const [site, pin] = [...PIN_OF_SITE][0]!;
    const report = JSON.stringify({
      utilization: {
        SB_IO: { available: 96, used: 2 },
        ICESTORM_LC: { available: 1280, used: 7 },
        SOMETHING_ELSE: { available: 1, used: 0 },
      },
      fmax: { clk$SB_IO_IN_$glb_clk: { achieved: 447.8280334, constraint: 12 } },
    });
    const routed = JSON.stringify({
      modules: {
        top: {
          cells: {
            'count[10]$sb_io': { type: 'SB_IO', attributes: { NEXTPNR_BEL: site } },
            'count[2]$sb_io': { type: 'SB_IO', attributes: { NEXTPNR_BEL: 'X99/Y99/io0' } },
            lut: { type: 'ICESTORM_LC', attributes: {} },
          },
        },
      },
    });
    const p = readPlacement(report, routed);
    expect(p.use.map((u) => u.id)).toEqual(['ICESTORM_LC', 'SB_IO']);
    expect(p.fmax).toEqual([{ clock: 'clk', mhz: 447.8 }]);
    // Bits sort by number; a site the table doesn't know keeps no pin number.
    expect(p.pins).toEqual([
      { port: 'count[2]', pin: null, site: 'X99/Y99/io0' },
      { port: 'count[10]', pin, site },
    ]);
  });
});

/** Height of each package above the board, for hit boxes and camera framing. */
export const PACKAGE_HEIGHT: Record<string, number> = {
  'DIL28-3': 7.3,
  '1X06': 8.5,
  '1X08': 8.5,
  '1X10': 8.5,
  '2X02': 8.3,
  '2X03': 8.3,
  PANASONIC_D: 6.2,
  QS: 3.5,
  TS42: 3.2,
  'POWERSUPPLY_DC-21MM': 11,
  PN61729: 11,
  SMB: 2.1,
  SOT223: 1.6,
  L1812: 1.0,
  // The Pico's pins are pads in the board's surface.
  'PICO-PINS': 0.05,
};

export const heightOf = (pkg: string) => PACKAGE_HEIGHT[pkg] ?? 0.9;

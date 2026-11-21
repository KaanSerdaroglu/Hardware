/**
 * Short name for a chip pin from the schematic's label: "(SCK)PB5" → "PB5",
 * "RESET(PC1/DW)" → "RESET", "XTAL1" → "XTAL1".
 */
export function chipPinShortName(raw: string): string {
  if (!raw.startsWith('(')) return raw.split('(')[0] || raw;
  const ports = raw.match(/P[A-H]\d/g);
  return ports?.[ports.length - 1] ?? raw.replace(/[()]/g, '');
}

/** True for a port pin name such as "PB5". */
export const isPortPin = (name: string) => /^P[A-H]\d$/.test(name);

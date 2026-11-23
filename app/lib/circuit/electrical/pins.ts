import { unoBoard } from '../../board';

/** Worker-safe mapping from the official CAD nets and schematic pad names. No teaching-card UI. */
export const circuitChipPinOfHeader = new Map<string, string>();
const mcu = unoBoard.parts.groups.find((g) => g.id === 'atmega328p')!.refdes[0]!;
for (const [pad, name] of Object.entries(unoBoard.geometry.pinNames?.[mcu] ?? {})) {
  const pin = /P[BCD][0-7]/.exec(name)?.[0];
  if (!pin) continue;
  for (const terminal of unoBoard.netByPad.get(`${mcu}.${pad}`)?.pads ?? [])
    if (unoBoard.pinById.has(terminal)) circuitChipPinOfHeader.set(terminal, pin);
}

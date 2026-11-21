import { unoBoard } from '../board';
import { arduinoLabels, chipPart, getChip, headerPinsForChipPin } from '../chips';

/**
 * How the simulated chip's pins meet the Uno: Arduino names ("D13", "A0") to chip pins ("PB5",
 * "PC0"), and chip pins to the header pins they reach on the board ("IOH.6", "ICSP.3"). All of it
 * comes from the chip model and Arduino's CAD file, like the chip explorer's pin links.
 */
const chip = getChip('atmega328p')!;
const part = chipPart(unoBoard, chip.id)!;
const labels = arduinoLabels(unoBoard, part.refdes, chip);

/** "D6" → "PD6", "A0" → "PC0". */
export const chipPinOf = new Map<string, string>();
for (const [number, label] of labels) {
  const pin = chip.pins.find((p) => p.number === number);
  if (pin) chipPinOf.set(label, pin.name);
}

/** "PB5" → ["IOH.6", "ICSP.3"]: every header pin wired to that chip pin. */
export const headerPinsOf = new Map<string, string[]>();
for (const pin of chip.pins) {
  const { pins, supply } = headerPinsForChipPin(unoBoard, part.refdes, pin.number);
  if (!supply && pins.length)
    headerPinsOf.set(
      pin.name,
      pins.map((h) => h.id),
    );
}

/** ADC channel of an analog pin: "A0" → 0. */
export const analogChannel = (label: string) =>
  /^A([0-5])$/.test(label) ? Number(label.slice(1)) : undefined;

/** "PB5" → "D13": the Arduino name of a chip pin, when it has one. */
export const arduinoLabelOf = new Map<string, string>(
  [...chipPinOf].map(([label, pin]) => [pin, label]),
);

/** "IOH.6" → "PB5": the chip port pin a header pin is wired to. */
export const chipPinOfHeader = new Map<string, string>();
for (const [pin, headers] of headerPinsOf)
  if (/^P[BCD]\d$/.test(pin)) for (const h of headers) chipPinOfHeader.set(h, pin);

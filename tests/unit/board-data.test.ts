import { describe, expect, it } from 'vitest';
import { BoardGeometrySchema, BoardPartsSchema } from '../../app/schemas';
import {
  chipPinShortName,
  connectionsOf,
  refdesLabel,
  unoBoard,
  unoGeometry,
  unoParts,
} from '../../app/lib/board';

describe('Arduino Uno board data', () => {
  it('matches the schemas', () => {
    expect(BoardGeometrySchema.safeParse(unoGeometry).success).toBe(true);
    expect(BoardPartsSchema.safeParse(unoParts).success).toBe(true);
  });

  it('has the real board dimensions (68.6 × 53.3 mm)', () => {
    expect(unoBoard.size[0]).toBeCloseTo(68.58, 1);
    expect(unoBoard.size[1]).toBeCloseTo(53.34, 1);
  });

  it('puts every physical part in exactly one group', () => {
    const grouped = unoParts.groups.flatMap((g) => g.refdes);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect(new Set(grouped)).toEqual(new Set(unoGeometry.parts.map((p) => p.refdes)));
  });

  it('places the main chips where the Rev3 layout has them', () => {
    const zu4 = unoBoard.partByRefdes.get('ZU4');
    expect(zu4?.package).toBe('DIL28-3');
    expect(unoBoard.groupByRefdes.get('U3')?.id).toBe('atmega16u2');
    expect(unoBoard.groupByRefdes.get('TX')?.id).toBe('led-tx-rx');
  });

  it('leaves out the trademarked name and credits from the silkscreen', () => {
    const texts = unoGeometry.silkText.map((t) => t.text);
    expect(texts).not.toContain('Arduino');
    expect(texts).not.toContain('UNO');
    expect(texts).toContain('DIGITAL');
    expect(texts).toContain('A0');
  });

  it('labels groups of parts compactly', () => {
    expect(refdesLabel(['U3'])).toBe('U3');
    expect(refdesLabel(['TX', 'RX'])).toBe('TX, RX');
    expect(refdesLabel(['C1', 'C2', 'C4'])).toBe('C1 +2');
  });
});

describe('header pins', () => {
  it('gives every header pin its printed label and signal', () => {
    expect(unoBoard.pinsByRefdes.get('IOH')).toHaveLength(10);
    expect(unoBoard.pinById.get('IOH.6')).toMatchObject({ label: 'D13', net: 'SCK' });
    expect(unoBoard.pinById.get('AD.1')).toMatchObject({ label: 'A0', net: 'AD0' });
    expect(unoBoard.pinById.get('POWER.1')?.net).toBeUndefined();
  });

  it('traces D13 to pin 19 (PB5) of the ATmega328P', () => {
    const conns = connectionsOf(unoBoard, unoBoard.pinById.get('IOH.6')!);
    const chip = conns.find((c) => c.refdes === 'ZU4');
    expect(chip?.pad).toBe('19');
    expect(chipPinShortName(chip!.chipPin!)).toBe('PB5');
    expect(conns.some((c) => c.refdes === 'ICSP' && c.headerLabel === 'SCK')).toBe(true);
  });

  it('shows that A4 and SDA are the same wire', () => {
    const conns = connectionsOf(unoBoard, unoBoard.pinById.get('AD.5')!);
    expect(conns.map((c) => `${c.refdes}.${c.pad}`)).toEqual(
      expect.arrayContaining(['IOH.9', 'ZU4.27']),
    );
  });

  it('shortens schematic pin names', () => {
    expect(chipPinShortName('(SCK)PB5')).toBe('PB5');
    expect(chipPinShortName('(ADC0)PC0)')).toBe('PC0');
    expect(chipPinShortName('(PD0/MISO/PCINT3)PB3')).toBe('PB3');
    expect(chipPinShortName('RESET(PC1/DW)')).toBe('RESET');
    expect(chipPinShortName('XTAL1')).toBe('XTAL1');
  });
});

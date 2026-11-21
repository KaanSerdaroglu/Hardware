import { describe, expect, it } from 'vitest';
import { unoBoard } from '../../app/lib/board';
import {
  addressesOf,
  arduinoLabels,
  resetHex,
  bitRange,
  bitRows,
  chipPart,
  getChip,
  headerPinsForChipPin,
  indexChip,
} from '../../app/lib/chips';

const chip = getChip('atmega328p')!;
const index = indexChip(chip);

/**
 * Registers the phase 5 demos touch, directly or through the Arduino core's start-up code
 * (Blink: GPIO; Fade: PWM on a timer; AnalogRead: ADC; Serial: USART; Button: input with a
 * pull-up). Phase 4 is done when each of these is modelled, with its block, and cited.
 */
const DEMO_REGISTERS = {
  blink: ['DDRB', 'PORTB', 'PINB'],
  fade: [
    'TCCR0A',
    'TCCR0B',
    'TCNT0',
    'OCR0A',
    'OCR0B',
    'TCCR1A',
    'TCCR1B',
    'OCR1A',
    'TCCR2A',
    'TCCR2B',
    'OCR2A',
    'OCR2B',
  ],
  analogRead: ['ADMUX', 'ADCSRA', 'ADCSRB', 'ADC', 'DIDR0', 'PRR'],
  serial: ['UDR0', 'UCSR0A', 'UCSR0B', 'UCSR0C', 'UBRR0'],
  button: ['DDRD', 'PORTD', 'PIND', 'MCUCR'],
  timekeeping: ['TIMSK0', 'TIFR0', 'SREG', 'SP'],
};

describe('ATmega328P chip model', () => {
  it('has every block named in the brief', () => {
    const names = chip.blocks.map((b) => b.id);
    for (const id of [
      'cpu',
      'flash',
      'sram',
      'eeprom',
      'clock',
      'port-b',
      'port-c',
      'port-d',
      'timer0',
      'timer1',
      'timer2',
      'adc',
      'usart0',
      'spi',
      'twi',
      'interrupts',
      'comparator',
    ])
      expect(names).toContain(id);
  });

  it.each(Object.entries(DEMO_REGISTERS))('models and cites the registers %s uses', (_, names) => {
    for (const name of names) {
      const reg = chip.registers.find((r) => r.name === name);
      expect(reg, name).toBeDefined();
      expect(reg!.citations.length, name).toBeGreaterThan(0);
      expect(index.blockById.get(reg!.block)?.registers, name).toContain(reg!.id);
    }
  });

  it('puts blocks on the diagram grid without overlaps', () => {
    const taken = new Map<string, string>();
    for (const b of chip.blocks) {
      const { x, y, w, h } = b.layout;
      expect(x + w, b.id).toBeLessThanOrEqual(12);
      for (let i = x; i < x + w; i++)
        for (let j = y; j < y + h; j++) {
          expect(taken.get(`${i},${j}`), `${b.id} overlaps`).toBeUndefined();
          taken.set(`${i},${j}`, b.id);
        }
    }
  });

  it('lists all 28 pins of the Uno package', () => {
    expect(chip.pins.map((p) => p.number).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 28 }, (_, i) => i + 1),
    );
  });
  it('gives every block both reading levels and a review status', () => {
    for (const b of chip.blocks) {
      expect(b.inDepth.body, b.id).not.toBe('');
      expect(b.status, b.id).toMatch(/^(draft|checked)$/);
    }
    for (const r of chip.registers) expect(r.inDepth.description, r.name).not.toBe('');
  });

  it('has a settings table for every multi-bit setting the demos use', () => {
    const tableOf = (reg: string, bit: string) =>
      index.registerById.get(reg)?.bits.find((f) => f.name === bit)?.settings?.[0];
    for (const [reg, bit, rows] of [
      ['tccr0b', 'CS02', 8],
      ['tccr0a', 'WGM01', 8],
      ['tccr1a', 'WGM11', 16],
      ['admux', 'MUX3', 12],
      ['admux', 'REFS1', 4],
      ['adcsra', 'ADPS2', 8],
      ['ucsr0c', 'UCSZ01', 8],
    ] as const) {
      const t = tableOf(reg, bit);
      expect(t, `${reg}.${bit}`).toBeDefined();
      expect(t!.rows, `${reg}.${bit}`).toHaveLength(rows);
      expect(t!.rows.every((r) => r.value.length === t!.bits.length)).toBe(true);
    }
  });
});

describe('chip helpers', () => {
  it('shows I/O addresses only for the first 64 I/O registers', () => {
    expect(addressesOf(index.registerById.get('portb')!)).toEqual({ data: '0x25', io: '0x05' });
    expect(addressesOf(index.registerById.get('tccr1a')!)).toEqual({ data: '0x80' });
  });

  it('lays a register out as rows of eight bits, bit 7 first', () => {
    const rows = bitRows(index.registerById.get('tccr0a')!);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.cells.map((c) => c.field.name ?? '–')).toEqual([
      'COM0A1',
      'COM0A0',
      'COM0B1',
      'COM0B0',
      '–',
      'WGM01',
      'WGM00',
    ]);
    expect(rows[0]!.cells.reduce((n, c) => n + c.span, 0)).toBe(8);
  });

  it('splits a 16-bit field across both rows', () => {
    const rows = bitRows(index.registerById.get('tcnt1')!);
    expect(rows.map((r) => r.hi)).toEqual([15, 7]);
    expect(rows.map((r) => r.cells[0]!.span)).toEqual([8, 8]);
    expect(bitRange(rows[0]!.cells[0]!.field)).toBe('15:0');
  });

  it('finds the chip on the board and traces its pins to the headers', () => {
    const part = chipPart(unoBoard, 'atmega328p');
    expect(part?.refdes).toBe('ZU4');
    // PB5 (pin 19) is D13 and SCK on the ICSP header.
    const sck = headerPinsForChipPin(unoBoard, 'ZU4', 19);
    expect(sck.pins.map((p) => `${p.label}@${p.id}`).sort()).toEqual(['D13@IOH.6', 'SCK@ICSP.3']);
    // PC6 is RESET: on the power header and the ICSP header.
    expect(
      headerPinsForChipPin(unoBoard, 'ZU4', 1)
        .pins.map((p) => p.id)
        .sort(),
    ).toEqual(['ICSP.5', 'POWER.3']);
    // Ground reaches everything, so it is summarised.
    expect(headerPinsForChipPin(unoBoard, 'ZU4', 8)).toMatchObject({ supply: true, pins: [] });
    // XTAL1 goes to the resonator, not to a header.
    expect(headerPinsForChipPin(unoBoard, 'ZU4', 9).pins).toEqual([]);
  });
  it('works out reset values from the datasheet bits', () => {
    expect(resetHex(index.registerById.get('ucsr0a')!)).toBe('0x20');
    expect(resetHex(index.registerById.get('twsr')!)).toBe('0xF8');
    expect(resetHex(index.registerById.get('sp')!)).toBe('0x08FF');
    // CLKPR depends on a fuse, PINB on the pins: no single value.
    expect(resetHex(index.registerById.get('clkpr')!)).toBeUndefined();
    expect(resetHex(index.registerById.get('pinb')!)).toBeUndefined();
  });

  it('names each pin the way the Arduino board does', () => {
    const labels = arduinoLabels(unoBoard, 'ZU4', chip);
    expect(labels.get(19)).toBe('D13');
    expect(labels.get(23)).toBe('A0');
    expect(labels.get(27)).toBe('A4');
    expect(labels.get(1)).toBe('RESET');
    expect(labels.has(9)).toBe(false); // XTAL1 is not on a header
    expect(labels.has(21)).toBe(false); // AREF is already called AREF
  });
});

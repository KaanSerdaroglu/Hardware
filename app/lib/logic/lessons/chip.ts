import { PinState } from 'avr8js';
import { CLOCK_HZ } from '../../sim/constants';
import type { Uno } from '../../sim/uno';

/** One sample per lesson tick: each signal's value, or null when it is not known. */
export type Row = Record<string, number | null>;

/** What the real block did over one window. */
export interface ChipWindow {
  rows: Row[];
  /** Chip time at the window's start, in ms. */
  atMs: number;
  /** Cycles per lesson tick. */
  cyclesPerTick: number;
  /** For the PWM lesson: the compare value (OCR0A) during the window. */
  duty?: number;
  /** For the SPI lesson: the byte sent. */
  byte?: number;
  /** For the SPI lesson: the waveform is drawn from the byte and the SPI settings, not measured. */
  drawn?: boolean;
}

// ATmega328P data addresses (datasheet register summary).
const TCCR0A = 0x44;
const OCR0A = 0x47;
const COM0A1 = 0x80;
const SPCR_SPE = 0x40;
const SPCR_DORD = 0x20;
const SPCR_MSTR = 0x10;
const SPCR_CPOL = 0x08;
const SPCR_CPHA = 0x04;
const SPSR_SPI2X = 0x01;

/** Gives up when the chip does not reach the starting point within this much chip time. */
const LIMIT_CYCLES = CLOCK_HZ * 2;

const timer0 = (uno: Uno) => uno.timers[0]!;

/** Runs until Timer0's counter changes (one timer tick); false if it never does. */
function nextTimerTick(uno: Uno): boolean {
  const t = timer0(uno);
  const before = t.debugTCNT;
  const end = uno.cpu.cycles + 4096;
  while (t.debugTCNT === before) {
    uno.step();
    if (uno.cpu.cycles > end) return false;
  }
  return true;
}

/** Runs until Timer0 has just wrapped from its top value to 0. */
function toWrap(uno: Uno, limit = LIMIT_CYCLES) {
  const end = uno.cpu.cycles + limit;
  const t = timer0(uno);
  while (uno.cpu.cycles < end) {
    const before = t.debugTCNT;
    if (!nextTimerTick(uno)) break;
    if (t.debugTCNT === 0 && before !== 0) return;
  }
  throw new Error('Timer0 did not count: is the timer running in this sketch?');
}

/**
 * Timer0 counting: starts at a wrap (count 0) and samples TCNT0 and whether the overflow flag
 * TOV0 was raised, once per timer tick, for `ticks` ticks after it.
 */
export function recordTimer0Count(uno: Uno, ticks: number): ChipWindow {
  toWrap(uno);
  const atMs = uno.timeMs;
  const t = timer0(uno);
  const rows: Row[] = [{ count: 0, ovf: 1 }];
  for (let k = 1; k <= ticks; k++) {
    const before = uno.flagTotals.TIMER0_OVF ?? 0;
    nextTimerTick(uno);
    rows.push({ count: t.debugTCNT, ovf: (uno.flagTotals.TIMER0_OVF ?? 0) > before ? 1 : 0 });
  }
  return { rows, atMs, cyclesPerTick: 64 };
}

/**
 * Timer0 fast PWM on OC0A (pin 6): starts at a wrap while the PWM output is connected, and
 * samples TCNT0, OCR0A and the pin each timer tick. A window in which OCR0A changes, or the
 * sketch disconnects the output (analogWrite(0) and (255) use a plain digital write instead),
 * is skipped, and the next one recorded.
 */
export function recordTimer0Pwm(uno: Uno, ticks: number): ChipWindow {
  const t = timer0(uno);
  const end = uno.cpu.cycles + LIMIT_CYCLES * 4;
  while (uno.cpu.cycles < end) {
    toWrap(uno);
    const atMs = uno.timeMs;
    const duty = uno.cpu.data[OCR0A]!;
    if (!(uno.cpu.data[TCCR0A]! & COM0A1)) continue;
    const pin = () => (uno.ports.D.pinState(6) === PinState.High ? 1 : 0);
    const rows: Row[] = [{ count: 0, duty, pwm: pin() }];
    let steady = true;
    for (let k = 1; k <= ticks && steady; k++) {
      nextTimerTick(uno);
      const d = uno.cpu.data[OCR0A]!;
      steady = d === duty && !!(uno.cpu.data[TCCR0A]! & COM0A1);
      rows.push({ count: t.debugTCNT, duty: d, pwm: pin() });
    }
    if (steady) return { rows, atMs, cyclesPerTick: 64, duty };
  }
  throw new Error('No steady PWM window found on pin 6.');
}

/**
 * The SPI block sending one byte. avr8js gives the byte, its start and the settings but does
 * not drive SCK and MOSI, so the waveform is drawn from them as the datasheet's figure "SPI
 * Transfer Format with CPHA = 0" shows: one sample per half SCK period, the clock low first,
 * each bit on MOSI before the rising edge that samples it, and `done` once all eight are out.
 */
export function recordSpiByte(uno: Uno): ChipWindow {
  const start = uno.spiSent.length;
  const end = uno.cpu.cycles + LIMIT_CYCLES;
  while (uno.spiSent.length === start && uno.cpu.cycles < end) uno.step();
  const sent = uno.spiSent.at(-1);
  if (!sent || uno.spiSent.length === start) throw new Error('The sketch sent nothing over SPI.');
  const { value, spcr, spsr } = sent;
  if (!(spcr & SPCR_SPE) || !(spcr & SPCR_MSTR))
    throw new Error('The SPI block is not enabled as a master.');
  if (spcr & (SPCR_CPOL | SPCR_CPHA | SPCR_DORD))
    throw new Error('This lesson draws SPI mode 0, most significant bit first.');
  const divider = [4, 16, 64, 128][spcr & 0x03]! / (spsr & SPSR_SPI2X ? 2 : 1);
  const rows: Row[] = [];
  for (let k = 0; k < 16; k++)
    rows.push({ sck: k % 2, mosi: (value >> (7 - Math.floor(k / 2))) & 1, done: 0 });
  rows.push({ sck: 0, mosi: null, done: 1 });
  // Let the transfer finish on the chip, so the next window starts with the next byte.
  uno.run(divider * 8);
  return {
    rows,
    atMs: (sent.cycle / CLOCK_HZ) * 1000,
    cyclesPerTick: divider / 2,
    byte: value,
    drawn: true,
  };
}

/**
 * Shared by the simulator (in its worker) and the page: the clock, and the shape of a frame.
 * Kept apart from uno.ts so the page can use them without bundling the simulator itself.
 */

/** The Uno's clock: the 16 MHz resonator. */
export const CLOCK_HZ = 16_000_000;

export type PortName = 'B' | 'C' | 'D';
/** Port pins that exist on the ATmega328P in its 28-pin package. */
export const PORT_PINS: Record<PortName, number> = { B: 8, C: 7, D: 8 };

/** What one pin did during a frame. */
export type PinFrame = {
  /** Chip pin name, e.g. "PB5". */
  name: string;
  mode: 'output' | 'input' | 'pullup' | 'pulldown';
  /** Level at the end of the frame. */
  high: boolean;
  /** Share of the frame the pin spent high, 0..1. */
  duty: number;
  /** Switching fast enough to count as PWM rather than an on/off level. */
  pwm: boolean;
  /** How many times the pin changed during the frame. */
  changes: number;
};

/**
 * A pin's waveform during one frame, for the logic analyser: its level at the start and the clock
 * cycle of every change. A pin that changed more than EDGE_LIMIT times keeps only its duty cycle.
 */
export type PinEdges = { start: boolean; times: number[]; band?: number };

/** A register the tracer reads every frame: data address and width. */
export type TracedRegister = { address: number; size: 8 | 16 | 32 };

export type UnoFrame = {
  /** Simulated time since reset, in milliseconds. */
  timeMs: number;
  cycles: number;
  pins: PinFrame[];
  /** Text the sketch sent over serial since the last frame. */
  serialOut: string;
  /** On-board LEDs by name, brightness 0..1: the Uno's L, TX, RX and ON; the Pico's LED. */
  leds: Record<string, number>;
  /** Frame start, in clock cycles. */
  startCycles: number;
  /** Values of the traced registers at the end of the frame, in the order they were given. */
  regs: number[];
  /** Interrupt flags raised during the frame, by vector name ("TIMER0_OVF"), enabled or not. */
  flags: Record<string, number>;
  /** Interrupt routines the CPU entered during the frame, by vector name. */
  entered: Record<string, number>;
  /** Pins that changed during the frame, by chip pin name. */
  edges: Record<string, PinEdges>;
  /** The event that stopped the chip: "pause on" caught one ("ADC"), or a line stop ("line:9"). */
  pausedOn: string | null;
  /** The sketch line the CPU last reached, when a line map is loaded. */
  line: number | null;
};

/** Most pin changes kept per pin per frame for the logic analyser. */
export const EDGE_LIMIT = 2000;

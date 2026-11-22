import type { TraceProfile } from '../sim/trace';
import { PICO_CLOCK_HZ } from './pico';

const bit = (v: number, n: number) => (v >>> n) & 1;

/**
 * The RP2040 on the Pico, for the tracer: when each block counts as switched on, from the
 * registers content/chips/rp2040.json traces, and what makes it light up as active in a frame.
 */
export const RP2040_PROFILE: TraceProfile = {
  clockHz: PICO_CLOCK_HZ,
  onRules: {
    cores: (_, running) => running,
    xip: (_, running) => running,
    sram: (_, running) => running,
    rom: (_, running) => running,
    clocks: (_, running) => running,
    power: () => true,
    // SIO drives a pin when it is an output (GPIO_OE).
    sio: (r) => r('gpio-oe') !== 0,
    // GPIO25's function select is 31 (none) until a program picks a block for it.
    'io-bank0': (r) => (r('gpio25-ctrl') & 0x1f) !== 0x1f || r('gpio-oe') !== 0,
    pwm: (r) => !!bit(r('pwm-ch4-csr'), 0),
    timer: (r) => r('timer-armed') !== 0,
    adc: (r) => !!bit(r('adc-cs'), 0),
    uart: (r) => !!bit(r('uart0-cr'), 0),
    pio: (r) => (r('pio0-ctrl') & 0xf) !== 0,
  },
  active(frame, changed) {
    const out: string[] = [];
    if (frame.pins.some((p) => p.changes)) out.push('io-bank0');
    if (changed.has('gpio-out')) out.push('sio');
    if (frame.pins.some((p) => p.pwm) || changed.has('pwm-ch4-cc')) out.push('pwm');
    if (changed.has('timer-alarm0')) out.push('timer');
    if (changed.has('adc-result')) out.push('adc');
    if (frame.serialOut) out.push('uart');
    if (changed.has('pio0-sm0-addr')) out.push('pio');
    return out;
  },
};

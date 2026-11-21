import type { PinFrame } from '../../lib/sim/constants';

/** The short level label shown next to a chip pin while a sketch runs. Inputs show nothing. */
export function levelText(pin: PinFrame | undefined, short = false) {
  if (!pin || pin.mode !== 'output') return undefined;
  if (pin.pwm) return { text: short ? 'PWM' : `PWM ${Math.round(pin.duty * 100)} %`, kind: 'pwm' };
  return pin.high ? { text: '1', kind: 'high' } : { text: '0', kind: 'low' };
}

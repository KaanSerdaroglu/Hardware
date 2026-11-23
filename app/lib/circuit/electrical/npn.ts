import { finding, type Finding, type NpnReading } from './types';

/** Conservative grounded-emitter switching profile, NOT the transistor's active-region hFE.
 * The 10:1 drive budget follows the two saturation test ratios in onsemi 2N3904/D rev 3, p. 2.
 * The remaining coefficients and operating limits are explicit teaching-model choices. */
export const NPN_PROFILE = {
  beta: 10,
  vbe: 0.65,
  vce: 0.1,
  baseOhms: 50,
  onOhms: 2,
  baseAmps: 0.005,
  collectorAmps: 0.05,
  watts: 0.1,
} as const;
export const unknownNpn = (): NpnReading => ({
  state: 'Unknown',
  vbe: null,
  vce: null,
  watts: null,
});

export function inspectNpn(
  label: string,
  affected: string[],
  base: number | null | undefined,
  collector: number | null | undefined,
  emitter: number | null | undefined,
  ib: number | null | undefined,
  ic: number | null | undefined,
): { reading: NpnReading; findings: Finding[] } {
  const findings: Finding[] = [];
  const add = (
    code: string,
    observation: string,
    hint: string,
    severity: Finding['severity'] = 'error',
  ) => findings.push(finding(code, affected, `${label}: ${observation}`, hint, 'npn', severity));
  if (base == null || collector == null || emitter == null || ib == null || ic == null) {
    add(
      'npn-unknown',
      'the transistor operating point cannot be determined.',
      'Check all three terminals, add a base-to-emitter pull-down for an undriven GPIO, and provide a resistive collector load. A path through an off ideal diode alone may leave the collector floating; this model does not invent leakage to fix that.',
    );
    return { reading: unknownNpn(), findings };
  }
  const vbe = base - emitter,
    vce = collector - emitter;
  const watts = vbe * ib + vce * ic;
  const limited = ib > 1e-10 && vce > NPN_PROFILE.vce + ic * NPN_PROFILE.onOhms + 1e-6;
  const reading: NpnReading = {
    state: ib <= 1e-10 ? 'Off' : limited ? 'Limited base drive' : 'Saturated switch',
    vbe,
    vce,
    watts,
  };
  if (
    vbe < -1e-8 ||
    vce < -1e-8 ||
    vbe > 5 + 1e-8 ||
    vce > 5 + 1e-8 ||
    (ib > 1e-10 && vce < NPN_PROFILE.vce - 1e-7)
  ) {
    reading.state = 'Outside model';
    add(
      'npn-voltage',
      `VBE = ${vbe.toFixed(4)} V and VCE = ${vce.toFixed(4)} V are outside this forward, 0–5 V switching profile.`,
      'Check emitter/collector assignments and the collector load. Reverse operation, externally forced voltages below the saturation floor and breakdown are not modeled.',
    );
  }
  if (ib > NPN_PROFILE.baseAmps + 1e-9)
    add(
      'npn-base-current',
      `base current ${(ib * 1000).toFixed(3)} mA exceeds the 5 mA model envelope.`,
      'Add or increase the series base resistor. Check that Base is not connected directly to a supply or output.',
    );
  if (ic > NPN_PROFILE.collectorAmps + 1e-9)
    add(
      'npn-collector-current',
      `collector current ${(ic * 1000).toFixed(3)} mA exceeds the 50 mA model envelope.`,
      'Increase load resistance or reduce the load; do not use this small-signal switching profile for high-current loads.',
    );
  if (watts > NPN_PROFILE.watts + 1e-9)
    add(
      'npn-power',
      `estimated dissipation ${(watts * 1000).toFixed(3)} mW exceeds the virtual 100 mW budget.`,
      'Reduce collector current and check base drive. Heating and damage are not simulated.',
    );
  if (limited)
    add(
      'npn-base-drive',
      'the load exceeds the conservative 10:1 collector/base drive budget; the switch is not saturated in this model.',
      'Reduce the base resistor within the 5 mA base and GPIO limits, or increase load resistance. These limited-drive readings are switching estimates, not a validated amplifier response.',
      'warning',
    );
  return { reading, findings };
}

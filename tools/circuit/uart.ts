/** Phase 1: sampled 8N1 line proof. Separate from avr8js's byte-only USART interface. */
import { issue, type Diagnostic } from './solver';

export const CLOCK = 16_000_000;
export type Edge = { cycle: number; level: boolean | null };
export type UartFrame = { start: number; baud: number; edges: Edge[] };
export type Reception = {
  byte: number | null;
  completeCycle: number;
  samples: { cycle: number; level: boolean | null; bit: string }[];
  diagnostics: Diagnostic[];
};

export function encode8n1(byte: number, start: number, baud: number): UartFrame {
  if (
    !Number.isInteger(byte) ||
    byte < 0 ||
    byte > 255 ||
    !Number.isFinite(start) ||
    start < 1 ||
    !Number.isFinite(baud) ||
    baud < 9600 ||
    baud > 120000
  )
    throw new Error('Proof UART requires a byte, positive start cycle and baud in 9600..120000.');
  const bits = [false, ...Array.from({ length: 8 }, (_, bit) => !!(byte & (1 << bit))), true];
  return {
    start,
    baud,
    edges: [
      { cycle: start - 1, level: true },
      ...bits.map((level, i) => ({ cycle: start + Math.round((i * CLOCK) / baud), level })),
    ],
  };
}

export function lineAt(edges: Edge[], cycle: number): boolean | null {
  let level: boolean | null = null;
  for (const edge of edges) {
    if (edge.cycle > cycle) break;
    level = edge.level;
  }
  return level;
}

export function decode8n1(frame: UartFrame, baud: number, groundConnected = true): Reception {
  const diagnostics: Diagnostic[] = [];
  const samples: Reception['samples'] = [];
  const result: Reception = { byte: null, completeCycle: frame.start, samples, diagnostics };
  if (!Number.isFinite(baud) || baud < 9600 || baud > 120000) {
    diagnostics.push(
      issue(
        'uart-unsupported',
        ['terminal'],
        'Receiver rate is outside the proof range.',
        'Select 9600..120000 baud and 8 data bits, no parity, one stop bit.',
      ),
    );
    return result;
  }
  result.completeCycle = frame.start + Math.ceil((10 * CLOCK) / baud);
  if (!groundConnected) {
    diagnostics.push(
      issue(
        'uart-ground',
        ['terminal.GND'],
        'No common reference connects the terminal and Uno.',
        'Connect the terminal ground to the Uno circuit ground.',
      ),
    );
    return result;
  }
  if (lineAt(frame.edges, frame.start - 1) !== true || lineAt(frame.edges, frame.start) !== false) {
    diagnostics.push(
      issue(
        'uart-no-start',
        ['RX'],
        'The receiver did not see an idle-to-start transition.',
        'Check the TX-to-RX wire, its driver and any pull-up or conflicting connection.',
      ),
    );
    return result;
  }
  let value = 0;
  for (let bit = -1; bit <= 8; bit++) {
    const cycle = frame.start + Math.round(((bit + 1.5) * CLOCK) / baud);
    const level = lineAt(frame.edges, cycle);
    samples.push({ cycle, level, bit: bit === -1 ? 'start' : bit === 8 ? 'stop' : `D${bit}` });
    if (level === null)
      diagnostics.push(
        issue(
          'uart-floating',
          ['RX'],
          `RX is undriven at cycle ${cycle}.`,
          'Connect a valid transmitter and shared reference; do not substitute zero for an unknown line.',
        ),
      );
    else if ((bit === -1 && level) || (bit === 8 && !level))
      diagnostics.push(
        issue(
          'uart-framing',
          ['RX'],
          `The ${bit === -1 ? 'start' : 'stop'} sample has the wrong level.`,
          'Check matching baud/frame settings and inspect the RX waveform.',
        ),
      );
    else if (bit >= 0 && bit < 8 && level) value |= 1 << bit;
  }
  // A proof-profile warning, not a universal UART tolerance guarantee. Decode actual samples.
  if (Math.abs(frame.baud / baud - 1) > 0.025)
    diagnostics.push(
      issue(
        'uart-rate-difference',
        ['TX', 'RX'],
        'The configured bit periods differ by more than the proof profile’s 2.5% warning threshold.',
        'Match terminal and firmware settings; inspect framing and received data.',
        'warning',
      ),
    );
  if (!diagnostics.some((d) => d.severity === 'error')) result.byte = value;
  return result;
}

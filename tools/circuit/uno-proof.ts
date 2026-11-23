import { usart0Config } from 'avr8js';
import { Uno } from '../../app/lib/sim/uno';
import { issue, solve, type Diagnostic } from './solver';
import { CLOCK, decode8n1, encode8n1, type Reception, type UartFrame } from './uart';

export type UnoProof = {
  transmitted: { frame: UartFrame; reception: Reception }[];
  received: number | null;
  unreadPreserved: number | null;
  diagnostics: Diagnostic[];
  pwmTransitions: number;
  electricalSolves: number;
  cycles: number;
  maxServiceDelay: number;
  elapsedMs: number;
};

/** Real AVR instruction loop: transmit U, toggle PB5 while waiting for UDR empty, repeat. */
const PROGRAM = [
  0x9a25, 0xe505, 0x9300, 0xc6, 0x9a2d, 0x982d, 0x9110, 0xc0, 0xff15, 0xcffa, 0xcff6,
];

export function runUnoProof(
  options: {
    chunk?: number;
    connected?: boolean;
    receiverBaud?: number;
    ground?: boolean;
    unread?: boolean;
    rxEnabled?: boolean;
    txEnabled?: boolean;
    unsupportedFrame?: boolean;
  } = {},
): UnoProof {
  const startTime = performance.now();
  const uno = new Uno(Uint8Array.from(PROGRAM.flatMap((word) => [word & 255, word >> 8])));
  const cpu = uno.cpu;
  cpu.writeData(usart0Config.UBRRL, 103);
  cpu.writeData(usart0Config.UCSRC, options.unsupportedFrame ? 0x24 : 6); // 7E1 or 8N1
  cpu.writeData(
    usart0Config.UCSRB,
    (options.txEnabled === false ? 0 : 8) | (options.rxEnabled === false ? 0 : 16),
  );
  if (options.unread) uno.usart.writeByte(0x33, true);
  const divider = cpu.data[usart0Config.UBRRL]! | (cpu.data[usart0Config.UBRRH]! << 8);
  const multiplier = cpu.data[usart0Config.UCSRA]! & 2 ? 8 : 16;
  const bitBaud = CLOCK / (multiplier * (divider + 1));
  const result: UnoProof = {
    transmitted: [],
    received: null,
    unreadPreserved: null,
    diagnostics: [],
    pwmTransitions: 0,
    electricalSolves: 0,
    cycles: 0,
    maxServiceDelay: 0,
    elapsedMs: 0,
  };
  const supported = () =>
    uno.usart.bitsPerChar === 8 &&
    !uno.usart.parityEnabled &&
    uno.usart.stopBits === 1 &&
    !(cpu.data[usart0Config.UCSRC]! & 0xc0);
  const events: { cycle: number; run: () => void }[] = [];
  const add = (cycle: number, run: () => void) => {
    events.push({ cycle, run });
    events.sort((a, b) => a.cycle - b.cycle);
  };
  const route = (frame: UartFrame): UartFrame => ({
    ...frame,
    edges: frame.edges.map((edge) => {
      // A synthetic 1-ohm lead and a high-impedance receiver; no direct byte delivery.
      const line = solve({
        sources: [{ id: 'TX', node: 'tx', volts: edge.level ? 5 : 0 }],
        probes: ['rx'],
        devices:
          options.connected === false
            ? []
            : [{ kind: 'resistor', id: 'wire', a: 'tx', b: 'rx', ohms: 1 }],
      });
      result.electricalSolves++;
      const volts = line.volts?.rx;
      return {
        cycle: edge.cycle,
        level: volts === undefined ? null : volts >= 4 ? true : volts <= 1 ? false : null,
      };
    }),
  });
  // This callback replaces the explorer's direct monitor only inside this isolated proof.
  uno.usart.onByteTransmit = (byte) => {
    if (!supported()) {
      result.diagnostics.push(
        issue(
          'uart-unsupported',
          ['USART0'],
          'The proof adapter supports asynchronous 8N1 only.',
          'Select 8N1; other frame formats need a separately validated adapter.',
        ),
      );
      return;
    }
    if (!uno.usart.txEnable) {
      result.diagnostics.push(
        issue(
          'uart-disabled',
          ['TX'],
          'Transmit hook fired while TX is disabled.',
          'Enable TX before writing the data register.',
        ),
      );
      return;
    }
    const frame = route(encode8n1(byte, cpu.cycles, bitBaud));
    const reception = decode8n1(frame, options.receiverBaud ?? 9600, options.ground ?? true);
    add(reception.completeCycle, () => {
      result.transmitted.push({ frame, reception });
      result.diagnostics.push(...reception.diagnostics);
    });
  };
  uno.ports.B.addListener((value, old) => {
    if (!((value ^ old) & 32)) return;
    result.pwmTransitions++;
    const solution = solve({
      sources: [{ id: 'GPIO-proof', node: 'drive', volts: value & 32 ? 5 : 0 }],
      devices: [
        { kind: 'resistor', id: 'R', a: 'drive', b: 'led', ohms: 1000 },
        { kind: 'diode', id: 'LED', a: 'led', b: '0', drop: 2, ohms: 10 },
      ],
    });
    result.electricalSolves++;
    // Low portions of this deliberate pulse train are expected off states, not a fault.
    result.diagnostics.push(...solution.diagnostics.filter((d) => d.code !== 'not-conducting'));
  });
  // External terminal drives one frame toward the real USART's receive interface.
  const incoming = route(encode8n1(0x4b, 100, 9600));
  const decoded = decode8n1(incoming, bitBaud, options.ground ?? true);
  add(decoded.completeCycle, () => {
    if (!supported()) {
      result.diagnostics.push(
        issue(
          'uart-unsupported',
          ['USART0'],
          'The proof adapter supports asynchronous 8N1 only.',
          'Select 8N1 before sending.',
        ),
      );
      return;
    }
    result.diagnostics.push(...decoded.diagnostics);
    if (decoded.byte === null) return;
    if (!uno.usart.rxEnable || uno.usart.rxBusy || cpu.data[usart0Config.UCSRA]! & 0x80) {
      result.diagnostics.push(
        issue(
          'uart-receive-busy',
          ['Uno.RX'],
          'The receive register is disabled, busy or unread.',
          'Enable the receiver and read pending data before accepting another byte.',
        ),
      );
      if (cpu.data[usart0Config.UCSRA]! & 0x80)
        result.unreadPreserved = cpu.readData(usart0Config.UDR);
      return;
    }
    // Already sampled the complete frame: do not delay it a second time with writeByte's timer.
    uno.usart.writeByte(decoded.byte, true);
    result.received = cpu.readData(usart0Config.UDR);
  });
  const end = 36_000;
  const chunk = options.chunk ?? 1_000;
  if (!Number.isInteger(chunk) || chunk < 1) throw new Error('Chunk must be positive.');
  while (cpu.cycles < end) {
    const until = Math.min(end, cpu.cycles + chunk);
    while (cpu.cycles < until) {
      uno.step();
      // Drain all due circuit events in timestamp/insertion order, unlike display-frame sampling.
      while (events[0] && events[0].cycle <= cpu.cycles) {
        const event = events.shift()!;
        result.maxServiceDelay = Math.max(result.maxServiceDelay, cpu.cycles - event.cycle);
        event.run();
      }
    }
  }
  result.cycles = cpu.cycles;
  result.elapsedMs = performance.now() - startTime;
  return result;
}

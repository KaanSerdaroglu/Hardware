import type { CircuitProject } from '../../../schemas/circuit';
export type PinDrive = { mode: 'input' | 'pullup' | 'output'; high: boolean };
export type Drives = Record<string, PinDrive>;
export type Finding = {
  code: string;
  severity: 'warning' | 'error';
  affected: string[];
  observation: string;
  hint: string;
  source: 'uno' | 'gpio' | 'adc' | 'passive' | 'led' | 'diode' | 'npn' | 'uart' | 'model';
};
export type Event = Finding & { cycle: number; revision: number; resolved: boolean };
export type NpnReading = {
  state: 'Off' | 'Saturated switch' | 'Limited base drive' | 'Unknown' | 'Outside model';
  vbe: number | null;
  vce: number | null;
  watts: number | null;
};
export type Reading = {
  volts: Record<string, number | null>;
  amps: Record<string, number | null>;
  directions: Record<string, string>;
  pins: Record<string, number | null>;
  findings: Finding[];
  transistors: Record<string, NpnReading>;
};
export type TranscriptEntry = { dir: 'rx' | 'tx' | 'note'; text: string };
export type TerminalView = {
  baud: number;
  transcript: TranscriptEntry[];
  queued: number;
  sending: boolean;
  received: number;
  sent: number;
};
export type UartView = {
  mcu: {
    txEnabled: boolean;
    rxEnabled: boolean;
    format: string | null;
    buffered: number;
  } | null;
  terminals: Record<string, TerminalView>;
};
export type Snapshot = {
  generation: number;
  revision: number;
  running: boolean;
  cycle: number;
  reading: Reading;
  events: Event[];
  brightness: Record<string, number>;
  trace: { cycle: number; pin: string; level: boolean | null }[];
  droppedEdges: number;
  adc: { channel: number; volts: number; value: number; cycle: number } | null;
  pressed: string[];
  uart: UartView;
};
export type Command =
  | {
      type: 'configure';
      generation: number;
      revision: number;
      project: CircuitProject;
      flash?: Uint8Array;
      reset: boolean;
    }
  | { type: 'interact'; generation: number; project: CircuitProject; revision: number }
  | { type: 'button'; id: string; pressed: boolean }
  | { type: 'run'; speed: number }
  | { type: 'pause'; generation?: number }
  | { type: 'step'; cycles: number }
  | { type: 'uart-send'; id: string; bytes: number[] }
  | { type: 'uart-clear'; id: string };
export const finding = (
  code: string,
  affected: string[],
  observation: string,
  hint: string,
  source: Finding['source'] = 'model',
  severity: Finding['severity'] = 'error',
): Finding => ({ code, affected, observation, hint, source, severity });

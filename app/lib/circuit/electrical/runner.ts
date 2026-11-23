import {
  ADCMuxInputType,
  ADCReference,
  PinState,
  portBConfig,
  portCConfig,
  portDConfig,
} from 'avr8js';
import type { CircuitProject } from '../../../schemas/circuit';
import { Uno } from '../../sim/uno';
import type { PortName } from '../../sim/constants';
import { ElectricalNetwork, logicLevel, UNO_RXD, UNO_TXD } from './network';
import { InputValidity } from './inputValidity';
import { unknownNpn } from './npn';
import {
  finding,
  type Drives,
  type Event,
  type Finding,
  type Snapshot,
  type TranscriptEntry,
} from './types';
import {
  baudOf,
  CycleQueue,
  formatName,
  LineReceiver,
  LineTransmitter,
  McuUart,
  terminalFormat,
  unsupportedUartMode,
  type McuUartEvent,
  type Received,
} from './uart';

class CircuitStopped extends Error {}
const configs = { B: portBConfig, C: portCConfig, D: portDConfig };
const eventKey = (e: Finding) => `${e.code}:${e.affected.join('|')}`;
/** Characters the terminal transcript retains; the queue limit for text waiting to be sent. */
export const TRANSCRIPT_CHARS = 4000,
  TERMINAL_QUEUE = 256;
type Terminal = {
  transcript: TranscriptEntry[];
  tx: LineTransmitter | null;
  rx: LineReceiver | null;
  received: number;
  sent: number;
};
const show = (byte: number) =>
  byte === 10
    ? '\n'
    : byte === 13
      ? ''
      : byte >= 32 && byte < 127
        ? String.fromCharCode(byte)
        : `⟨0x${byte.toString(16).padStart(2, '0').toUpperCase()}⟩`;
const ms = (cycle: number) => `${(cycle / 16000).toFixed(3)} ms`;

/** Deterministic coordinator: no wall-clock or rendering dependencies. */
export class CircuitRunner {
  uno: Uno | null = null;
  network: ElectricalNetwork;
  reading: Snapshot['reading'];
  events: Event[] = [];
  pressed = new Set<string>();
  running = false;
  revision = 0;
  generation = 0;
  adc: Snapshot['adc'] = null;
  trace: Snapshot['trace'] = [];
  droppedEdges = 0;
  private lastLevels: Record<string, boolean | null> = {};
  private charge: Record<string, number> = {};
  private integratedAt = 0;
  private frameAt = 0;
  private solving = false;
  private dirty = true;
  private inputValidity = new InputValidity();
  private predictedMaskNext: number | null = null;
  private queue: CycleQueue | null = null;
  private mcuUart: McuUart | null = null;
  private terminals = new Map<string, Terminal>();
  /** Evidence from observed UART traffic, active until the circuit or program changes. */
  private uartEvents = new Map<string, Finding>();
  private uartCounts = new Map<string, number>();
  constructor(project: CircuitProject) {
    this.network = new ElectricalNetwork(project);
    this.reading = this.network.solve();
    this.record(this.reading.findings);
    this.syncTerminals();
  }
  private findings() {
    return [...this.reading.findings, ...this.uartEvents.values()];
  }
  private get boardId() {
    return this.network.project.components.find((c) => c.kind === 'uno')!.id;
  }
  get cycle() {
    return this.uno?.cpu.cycles ?? 0;
  }
  private record(findings: Finding[]) {
    const keys = new Set(findings.map(eventKey));
    this.events = this.events.map((e) => (keys.has(eventKey(e)) ? e : { ...e, resolved: true }));
    for (const f of findings) {
      const index = this.events.findIndex((e) => !e.resolved && eventKey(e) === eventKey(f));
      if (index < 0)
        this.events.push({ ...f, cycle: this.cycle, revision: this.revision, resolved: false });
      else this.events[index] = { ...this.events[index]!, ...f };
    }
    this.events = [
      ...this.events.filter((e) => e.resolved).slice(-100),
      ...this.events.filter((e) => !e.resolved),
    ];
  }
  private stop(f: Finding): never {
    this.record([...this.findings(), f]);
    this.running = false;
    throw new CircuitStopped(f.observation);
  }
  private integrate() {
    const elapsed = this.cycle - this.integratedAt;
    for (const c of this.network.project.components)
      if (c.kind === 'led')
        this.charge[c.id] =
          (this.charge[c.id] ?? 0) + Math.max(0, this.reading.amps[c.id] ?? 0) * elapsed;
    this.integratedAt = this.cycle;
  }
  configure(
    project: CircuitProject,
    revision: number,
    generation: number,
    reset: boolean,
    flash?: Uint8Array,
  ) {
    this.running = false;
    this.revision = revision;
    this.generation = generation;
    this.network = new ElectricalNetwork(project);
    if (reset) {
      this.uno = flash ? new Uno(flash) : null;
      this.pressed.clear();
      this.adc = null;
      this.trace = [];
      this.droppedEdges = 0;
      this.lastLevels = {};
      this.charge = {};
      this.integratedAt = 0;
      this.frameAt = 0;
      this.inputValidity = new InputValidity();
      this.events = this.events.map((e) => ({ ...e, resolved: true }));
      this.queue = null;
      this.mcuUart = null;
      for (const t of this.terminals.values()) {
        if (t.transcript.length) this.append(t, 'note', '\n— simulation reset —\n');
        t.tx = t.rx = null;
      }
      if (this.uno) this.installHooks(this.uno);
    }
    this.uartEvents.clear();
    this.uartCounts.clear();
    this.syncTerminals();
    this.pressed = new Set(
      [...this.pressed].filter((id) =>
        project.components.some((c) => c.id === id && c.kind === 'pushbutton'),
      ),
    );
    this.dirty = true;
    this.refresh();
  }
  interact(project: CircuitProject, revision: number, generation: number) {
    this.integrate();
    this.network = new ElectricalNetwork(project);
    this.syncTerminals();
    this.revision = revision;
    this.generation = generation;
    this.dirty = true;
    this.refresh();
  }
  button(id: string, pressed: boolean) {
    if (!this.network.project.components.some((c) => c.id === id && c.kind === 'pushbutton'))
      return;
    if (pressed) this.pressed.add(id);
    else this.pressed.delete(id);
    this.dirty = true;
    this.refresh();
  }
  private drives(): Drives {
    const drives: Drives = {};
    if (!this.uno) return drives;
    const pud = Boolean(this.uno.cpu.data[0x55]! & 0x10);
    for (const pin of this.network.pinNets.keys()) {
      const port = this.uno.ports[pin[1] as PortName],
        bit = Number(pin[2]);
      const state = port.pinState(bit);
      drives[pin] = {
        mode:
          state === PinState.Input
            ? 'input'
            : state === PinState.InputPullUp
              ? pud
                ? 'input'
                : 'pullup'
              : 'output',
        high: state === PinState.High,
      };
    }
    // USART pin overrides (DS40002061B p. 99): TXD is the transmitter's output while enabled;
    // RXD is an input whatever DDD0 says, with PORTD0 still selecting the pull-up.
    const uart = this.mcuUart;
    if (uart?.ownsTx && drives[UNO_TXD]) drives[UNO_TXD] = { mode: 'output', high: uart.tx.level };
    if (uart?.rxEnabled && drives[UNO_RXD])
      drives[UNO_RXD] = {
        mode: this.uno.cpu.data[0x2b]! & 1 && !pud ? 'pullup' : 'input',
        high: false,
      };
    return drives;
  }
  refresh() {
    if (!this.dirty || this.solving) return;
    this.solving = true;
    try {
      for (let turn = 0; turn < 32; turn++) {
        this.dirty = false;
        this.integrate();
        this.reading = this.network.solve(this.drives(), this.pressed, this.uartLevels());
        this.reading.findings.push(...this.uartWiring());
        this.record(this.findings());
        if (this.reading.findings.some((f) => f.severity === 'error')) {
          this.running = false;
          return;
        }
        for (const [pin, volts] of Object.entries(this.reading.pins)) {
          const level = logicLevel(volts);
          if (level !== this.lastLevels[pin]) {
            this.trace.push({ cycle: this.cycle, pin, level });
            this.lastLevels[pin] = level;
          }
          if (level !== null && this.uno)
            this.uno.ports[pin[1] as PortName].setPin(Number(pin[2]), level);
        }
        this.observeLines();
        if (this.trace.length > 512) {
          this.droppedEdges += this.trace.length - 512;
          this.trace = this.trace.slice(-512);
        }
        if (!this.dirty) return;
      }
      this.dirty = false;
      this.running = false;
      this.reading = {
        ...this.reading,
        transistors: Object.fromEntries(
          Object.keys(this.reading.transistors).map((id) => [id, unknownNpn()]),
        ),
        volts: Object.fromEntries(Object.keys(this.reading.volts).map((n) => [n, null])),
        pins: Object.fromEntries(Object.keys(this.reading.pins).map((n) => [n, null])),
        amps: Object.fromEntries(Object.keys(this.reading.amps).map((n) => [n, null])),
        findings: [
          ...this.reading.findings,
          finding(
            'feedback-limit',
            [],
            'Electrical feedback did not settle within 32 propagation rounds at one timestamp.',
            'Break the feedback loop or simplify the circuit. This quasi-static model cannot represent propagation delay or oscillation.',
          ),
        ],
      };
      this.record(this.findings());
    } finally {
      this.solving = false;
    }
  }
  private requireHealthy() {
    this.refresh();
    if (this.reading.findings.some((f) => f.severity === 'error')) throw new CircuitStopped();
  }
  private requireDigital(pin: string) {
    const v = this.reading.pins[pin];
    if (logicLevel(v) === null)
      this.stop(
        finding(
          'unknown-read',
          [`gpio:${pin}`, this.network.pinNets.get(pin) ?? pin],
          `${pin} was sampled without a determinate digital level (${v == null ? 'floating' : `${v.toFixed(3)} V`}). Execution stopped before using a guessed bit.`,
          'Connect the input to a valid driver or pull-up/pull-down. If the program reads a whole port, define every bit it uses.',
          'gpio',
        ),
      );
  }
  /** Infer only an immediately consumed bit mask. Otherwise require the entire port to be known. */
  private readMask(): number {
    this.predictedMaskNext = null;
    const cpu = this.uno!.cpu,
      op = cpu.progMem[cpu.pc]!;
    // SBI/CBI on PIN use a masked write; no input bit is consumed by the toggle operation.
    if ((op & 0xff00) === 0x9a00 || (op & 0xff00) === 0x9800) return 0;
    if ((op & 0xff00) === 0x9900 || (op & 0xff00) === 0x9b00) return 1 << (op & 7); // SBIC/SBIS
    const rd = (op >> 4) & 31;
    const words = (op & 0xfe0f) === 0x9000 ? 2 : 1; // LDS vs IN/LD
    const next = cpu.progMem[cpu.pc + words] ?? 0;
    if ((next & 0xf000) === 0x7000 && 16 + ((next >> 4) & 15) === rd) {
      this.predictedMaskNext = cpu.pc + words;
      return (next & 15) | ((next >> 4) & 0xf0); // ANDI
    }
    if ((next & 0xfc00) === 0x2000 && ((next >> 4) & 31) === rd) {
      const rr = (next & 15) | ((next >> 5) & 16);
      if (rr !== rd) {
        this.predictedMaskNext = cpu.pc + words;
        return cpu.data[rr]!;
      } // AND
    }
    return 255;
  }
  private installHooks(uno: Uno) {
    const cpu = uno.cpu;
    for (const [name, config] of Object.entries(configs)) {
      uno.ports[name as PortName].addListener(() => {
        this.dirty = true;
        this.refresh(); // includes timer overrides, before dependent sampling
      });
      const original = cpu.readHooks[config.PIN];
      cpu.readHooks[config.PIN] = (address) => {
        this.requireHealthy();
        const disabled =
          name === 'C' ? cpu.data[0x7e]! & 63 : name === 'D' ? (cpu.data[0x7f]! & 3) << 6 : 0;
        const used = this.readMask();
        const mask = used & ~cpu.data[config.DDR]! & ~disabled;
        let unknownDiscarded = 0;
        for (let bit = 0; bit < (name === 'B' || name === 'C' ? 6 : 8); bit++)
          if (mask & (1 << bit)) this.requireDigital(`P${name}${bit}`);
          else if (
            !(disabled & (1 << bit)) &&
            !(cpu.data[config.DDR]! & (1 << bit)) &&
            logicLevel(this.reading.pins[`P${name}${bit}`]) === null
          )
            unknownDiscarded |= 1 << bit;
        if (unknownDiscarded && this.predictedMaskNext !== null)
          this.inputValidity.mark((cpu.progMem[cpu.pc]! >> 4) & 31, unknownDiscarded);
        return (original ? original(address) : cpu.data[address]!) & ~disabled;
      };
    }
    const mcucr = cpu.writeHooks[0x55];
    cpu.writeHooks[0x55] = (value, old, address, mask) => {
      const handled = mcucr?.(value, old, address, mask);
      if (!handled) cpu.data[address] = value;
      this.dirty = true;
      this.refresh();
      return true;
    };
    this.queue = new CycleQueue(cpu);
    this.mcuUart = new McuUart(
      uno,
      this.queue,
      () => logicLevel(this.reading.pins[UNO_RXD]),
      () => {
        this.dirty = true;
        this.refresh();
      },
      (event) => this.mcuUartEvent(event),
    );
    this.syncTerminals();
    uno.adc.onADCRead = (input) => {
      this.requireHealthy();
      const refType = uno.adc.referenceVoltageType,
        prescaler = uno.adc.prescaler;
      if (
        input.type !== ADCMuxInputType.SingleEnded ||
        input.channel > 5 ||
        ![ADCReference.AVCC, ADCReference.Internal1V1].includes(refType) ||
        cpu.data[0x7a]! & 0x20
      )
        this.stop(
          finding(
            'adc-mode',
            [this.boardId],
            'This ADC mode is outside the supported single-conversion A0–A5 model.',
            'Use AVCC or internal 1.1 V reference, single conversions, and channels 0–5. External AREF, internal channels and auto-triggering are not yet modeled.',
            'adc',
          ),
        );
      if (prescaler !== 128)
        this.stop(
          finding(
            'adc-clock',
            [this.boardId],
            'This ADC profile supports the Uno’s 125 kHz ADC clock (prescaler 128).',
            'Set ADPS2:0 to 7 for the validated 10-bit conversion model.',
            'adc',
          ),
        );
      const channel = input.type === ADCMuxInputType.SingleEnded ? input.channel : 0;
      const ref = refType === ADCReference.AVCC ? 5 : 1.1;
      const duration = uno.adc.sampleCycles,
        first = duration / prescaler === 25;
      const sampleAt = (first ? 13.5 : 1.5) * prescaler;
      const left = cpu.data[0x7c]! & 0x20;
      const begin = cpu.cycles;
      cpu.addClockEvent(() => {
        if (!(cpu.data[0x7a]! & 0x80)) return;
        this.requireHealthy();
        const v = this.reading.pins[`PC${channel}`];
        if (v == null || v < -1e-8 || v > 5 + 1e-8)
          this.stop(
            finding(
              'adc-floating',
              [`gpio:PC${channel}`, this.network.pinNets.get(`PC${channel}`)!],
              `A${channel} has no valid 0–5 V sample.`,
              'Connect both ends of the potentiometer/divider to power and ground and its wiper to this ADC pin.',
              'adc',
            ),
          );
        const volts = Math.max(0, Math.min(5, v as number)); // only numerical roundoff after raw validation
        const value = Math.min(1023, Math.floor((volts * 1024) / ref));
        this.adc = { channel, volts, value, cycle: cpu.cycles };
        if (volts >= ref)
          this.record([
            ...this.findings(),
            finding(
              'adc-saturated',
              [`gpio:PC${channel}`, this.network.pinNets.get(`PC${channel}`)!],
              `A${channel} is at or above the ${ref} V reference; the result saturates at 1023.`,
              'Use a higher reference or reduce the input if you need to distinguish higher voltages.',
              'adc',
              'warning',
            ),
          ]);
        cpu.addClockEvent(
          () => {
            if (!(cpu.data[0x7a]! & 0x80)) return;
            const admux = cpu.data[0x7c]!;
            cpu.data[0x7c] = (admux & ~0x20) | left;
            uno.adc.completeADCRead(value);
            cpu.data[0x7c] = admux;
          },
          Math.max(1, begin + duration - cpu.cycles),
        );
      }, sampleAt);
    };
  }
  private baud(id: string) {
    const c = this.network.project.components.find((x) => x.id === id);
    return c?.kind === 'uart' ? c.parameters.baud : 9600;
  }
  private uartLevels() {
    return Object.fromEntries([...this.terminals].map(([id, t]) => [id, t.tx?.level ?? true]));
  }
  /** Keeps one terminal state per UART component; transcripts survive edits and resets. */
  private syncTerminals() {
    const ids = new Set(
      this.network.project.components.filter((c) => c.kind === 'uart').map((c) => c.id),
    );
    for (const id of this.terminals.keys()) if (!ids.has(id)) this.terminals.delete(id);
    for (const id of ids) {
      let t = this.terminals.get(id);
      if (!t)
        this.terminals.set(id, (t = { transcript: [], tx: null, rx: null, received: 0, sent: 0 }));
      if (!this.queue || !this.uno || t.tx) continue;
      const queue = this.queue,
        cpu = this.uno.cpu,
        state = t;
      t.tx = new LineTransmitter(
        queue,
        cpu,
        () => terminalFormat(this.baud(id)),
        () => {
          this.dirty = true;
          this.refresh();
        },
        (value) => this.terminalSent(id, state, value),
      );
      t.rx = new LineReceiver(
        queue,
        () => {
          const n = this.network.terminal(id);
          return n.grounded && n.rxWired ? logicLevel(this.reading.volts[n.rx]) : null;
        },
        () => terminalFormat(this.baud(id)),
        {
          complete: (frame) => this.terminalReceived(id, state, frame),
          unknown: (cycle, bit) => {
            this.append(state, 'note', '⟨undetermined⟩');
            this.uartEvent(
              'uart-terminal-unknown',
              [id],
              (n) =>
                `${this.label(id)} sampled an undetermined RX level during the ${bit} bit at ${ms(cycle)} (${n} time${n > 1 ? 's' : ''}); the character was discarded.`,
              'Check that terminal RX is wired to Uno D1 (TX) and that the terminal GND shares the Uno ground.',
            );
          },
        },
      );
    }
  }
  private label(id: string) {
    return this.network.project.components.find((c) => c.id === id)?.label ?? id;
  }
  private append(t: Terminal, dir: TranscriptEntry['dir'], text: string) {
    if (!text) return;
    const last = t.transcript[t.transcript.length - 1];
    if (last?.dir === dir) last.text += text;
    else t.transcript.push({ dir, text });
    let total = t.transcript.reduce((n, e) => n + e.text.length, 0);
    while (total > TRANSCRIPT_CHARS && t.transcript.length) {
      const first = t.transcript[0]!,
        cut = Math.min(first.text.length, total - TRANSCRIPT_CHARS);
      first.text = first.text.slice(cut);
      total -= cut;
      if (!first.text) t.transcript.shift();
    }
  }
  /** Records (or updates the count of) evidence from observed traffic. */
  private uartEvent(
    code: string,
    affected: string[],
    observation: (count: number) => string,
    hint: string,
    severity: Finding['severity'] = 'warning',
  ) {
    const key = `${code}:${affected.join('|')}`;
    const count = (this.uartCounts.get(key) ?? 0) + 1;
    this.uartCounts.set(key, count);
    this.uartEvents.set(key, finding(code, affected, observation(count), hint, 'uart', severity));
    this.record(this.findings());
  }
  private clearUartEvent(code: string, affected: string[]) {
    const key = `${code}:${affected.join('|')}`;
    if (!this.uartEvents.delete(key)) return;
    this.uartCounts.delete(key);
    this.record(this.findings());
  }
  private observeLines() {
    if (!this.uno) return;
    const cycle = this.cycle;
    this.mcuUart?.rx.observe(cycle);
    for (const t of this.terminals.values()) t.rx?.observe(cycle);
  }
  /** Static wiring and configuration checks, re-evaluated with every solve. */
  private uartWiring(): Finding[] {
    const out: Finding[] = [];
    const rxd = this.network.pinNets.get(UNO_RXD),
      txd = this.network.pinNets.get(UNO_TXD);
    const mcu = this.mcuUart;
    for (const c of this.network.project.components) {
      if (c.kind !== 'uart') continue;
      const t = this.network.terminal(c.id);
      if (t.txWired && t.tx === txd)
        out.push(
          finding(
            'uart-crossed',
            [c.id, t.tx],
            `${c.label}: TX is connected to Uno D1, which is the Uno's own TX output.`,
            'Cross the lines: terminal TX → Uno D0 (RX) and terminal RX ← Uno D1 (TX).',
            'uart',
            'warning',
          ),
        );
      if (t.rxWired && t.rx === rxd)
        out.push(
          finding(
            'uart-crossed',
            [c.id, t.rx],
            `${c.label}: RX is connected to Uno D0, which is the Uno's receive input; nothing transmits on that net.`,
            'Cross the lines: terminal TX → Uno D0 (RX) and terminal RX ← Uno D1 (TX).',
            'uart',
            'warning',
          ),
        );
      if (t.rxWired && t.grounded && logicLevel(this.reading.volts[t.rx]) === null)
        out.push(
          finding(
            'uart-terminal-rx-level',
            [c.id, t.rx],
            `${c.label}: RX is at ${this.reading.volts[t.rx] == null ? 'an unknown voltage' : `${this.reading.volts[t.rx]!.toFixed(3)} V`}, not a valid logic level, so the terminal cannot receive.`,
            'Connect terminal RX to Uno D1 (TX), and make sure nothing else pulls that net between levels.',
            'uart',
            'warning',
          ),
        );
      const linked = mcu && ((mcu.txEnabled && t.rx === txd) || (mcu.rxEnabled && t.tx === rxd));
      if (!linked) continue;
      const m = mcu.format,
        term = terminalFormat(c.parameters.baud);
      const error = baudOf(m) / baudOf(term) - 1;
      if (m.dataBits !== 8 || m.parity !== 'none' || Math.abs(error) > 0.02)
        out.push(
          finding(
            'uart-config-mismatch',
            [c.id, this.boardId],
            `${c.label} uses ${formatName(term)}; the Uno's USART0 is set to ${formatName(m)} (rate difference ${(error * 100).toFixed(2)}%).`,
            Math.abs(error) > 0.02
              ? 'Make the terminal baud match Serial.begin(). The datasheet recommends at most ±2% receiver rate error for 8-bit frames at normal speed; small offsets may still decode, larger ones produce framing errors or wrong characters.'
              : 'The terminal is fixed at 8 data bits, no parity, 1 stop bit. Use Serial.begin(baud) or SERIAL_8N1.',
            'uart',
            'warning',
          ),
        );
    }
    return out;
  }
  private stopUnknownRx(when: string): never {
    const v = this.reading.pins[UNO_RXD];
    return this.stop(
      finding(
        'uart-rx-unknown',
        [`gpio:${UNO_RXD}`, this.network.pinNets.get(UNO_RXD)!],
        `D0 (RXD) has no determinate level (${v == null ? 'unknown' : `${v.toFixed(3)} V`}) ${when}. Execution stopped before the USART used a guessed bit.`,
        'Connect the transmitter driving D0 to the shared ground (terminal GND → Uno GND), or remove what holds D0 between logic levels.',
        'uart',
      ),
    );
  }
  private mcuUartEvent(e: McuUartEvent) {
    const board = this.boardId;
    switch (e.kind) {
      case 'transmit': {
        const txd = this.network.pinNets.get(UNO_TXD);
        const listening = [...this.terminals.keys()].some((id) => {
          const t = this.network.terminal(id);
          return t.rxWired && t.rx === txd;
        });
        if (listening) this.clearUartEvent('uart-mcu-unrouted', [board]);
        else
          this.uartEvent(
            'uart-mcu-unrouted',
            [board],
            (n) =>
              `The Uno transmitted ${n} character${n > 1 ? 's' : ''} on D1 (TX), but no UART terminal RX is connected to that net.`,
            'Wire the terminal RX to Uno D1 (TX). The circuit workspace has no direct serial monitor.',
          );
        return;
      }
      case 'receive':
        if (e.frame.frameError || e.frame.parityError)
          this.uartEvent(
            'uart-mcu-frame-error',
            [board],
            (n) =>
              `The Uno received ${n} character${n > 1 ? 's' : ''} with ${e.frame.frameError ? 'a framing error (FE0: stop bit low)' : 'a parity error (UPE0)'}; the firmware sees the flag in UCSR0A.`,
            'Match the terminal baud and frame format to Serial.begin(), and check the TX → D0 wire.',
          );
        else this.clearUartEvent('uart-rx-disabled', [board]);
        return;
      case 'overrun':
        this.uartEvent(
          'uart-overrun',
          [board],
          (n) =>
            `Receive overrun: ${n} character${n > 1 ? 's were' : ' was'} lost because the two-character buffer and shift register were full (DOR0 set).`,
          'Read Serial (UDR0) more often, or send less data at once. Long delays in loop() let the buffer fill.',
        );
        return;
      case 'tx-disabled':
        this.uartEvent(
          'uart-tx-disabled',
          [board],
          (n) =>
            `The program wrote ${n} character${n > 1 ? 's' : ''} to UDR0 while the transmitter was disabled (TXEN0 = 0); nothing was sent.`,
          'Enable the transmitter first, for example with Serial.begin().',
        );
        return;
      case 'tx-ignored':
        this.uartEvent(
          'uart-tx-ignored',
          [board],
          (n) =>
            `${n} write${n > 1 ? 's' : ''} to UDR0 happened while the transmit buffer was full and ${n > 1 ? 'were' : 'was'} ignored.`,
          'Wait for UDRE0 before writing UDR0, as Serial.write() does.',
        );
        return;
      case 'rx-unknown':
        this.stopUnknownRx(`during the ${e.bit} bit sample at ${ms(e.cycle)}`);
    }
  }
  private terminalSent(id: string, t: Terminal, value: number) {
    t.sent++;
    this.append(t, 'tx', show(value));
    const n = this.network.terminal(id),
      board = this.boardId;
    const rxd = this.network.pinNets.get(UNO_RXD);
    const otherRx = [...this.terminals.keys()].some(
      (other) => other !== id && this.network.terminal(other).rx === n.tx,
    );
    if (!n.txWired || (n.tx !== rxd && !otherRx))
      this.uartEvent(
        'uart-terminal-unrouted',
        [id],
        (k) =>
          `${this.label(id)} sent ${k} character${k > 1 ? 's' : ''}, but its TX is not connected to Uno D0 (RX); nothing received them.`,
        'Wire terminal TX to Uno D0 (RX), with terminal GND to Uno GND.',
      );
    else {
      this.clearUartEvent('uart-terminal-unrouted', [id]);
      if (n.tx === rxd && !this.mcuUart?.rxEnabled)
        this.uartEvent(
          'uart-rx-disabled',
          [board],
          (k) =>
            `${k} character${k > 1 ? 's' : ''} arrived at D0 while the Uno's receiver was off (RXEN0 = 0); the firmware cannot see them.`,
          'Call Serial.begin() before sending, or check that the program enables the receiver.',
        );
    }
  }
  private terminalReceived(id: string, t: Terminal, frame: Received) {
    t.received++;
    this.append(
      t,
      'rx',
      frame.frameError
        ? `⟨0x${frame.value.toString(16).padStart(2, '0').toUpperCase()} framing error⟩`
        : show(frame.value),
    );
    if (frame.frameError) {
      const m = this.mcuUart?.format;
      this.uartEvent(
        'uart-terminal-framing',
        [id],
        (n) =>
          `${this.label(id)} saw ${n} framing error${n > 1 ? 's' : ''} (stop bit low), latest at ${ms(frame.end)}. Terminal: ${formatName(terminalFormat(this.baud(id)))}${m ? `; Uno USART0: ${formatName(m)}` : ''}.`,
        'Set the terminal baud to the rate in Serial.begin(). Characters decoded without a framing error may still be wrong when rates differ.',
      );
    } else this.clearUartEvent('uart-terminal-unknown', [id]);
  }
  /** Text typed into the terminal: transmitted on its TX line in simulated time. */
  uartSend(id: string, bytes: number[]) {
    const t = this.terminals.get(id);
    if (!t) return;
    if (!t.tx) {
      this.append(t, 'note', '⟨not sent: no program is loaded, so simulated time cannot advance⟩');
      return;
    }
    const accepted = t.tx.send(bytes, TERMINAL_QUEUE);
    if (accepted < bytes.length) {
      this.append(t, 'note', `⟨${bytes.length - accepted} byte(s) not queued: queue full⟩`);
      this.uartEvent(
        'uart-queue-full',
        [id],
        (n) =>
          `${this.label(id)}: ${bytes.length - accepted} byte(s) were refused because ${TERMINAL_QUEUE} bytes were already waiting (${n} time${n > 1 ? 's' : ''}).`,
        'Run the simulation so queued text is transmitted, then send the rest.',
      );
    }
  }
  uartClear(id: string) {
    const t = this.terminals.get(id);
    if (t) t.transcript = [];
  }
  step() {
    if (!this.uno) return;
    try {
      this.requireHealthy();
      const cpu = this.uno.cpu;
      if (!this.inputValidity.before(cpu))
        this.stop(
          finding(
            'unknown-register-use',
            [this.boardId],
            'The program may consume an unknown bit from a partially floating port read.',
            'Reset and define all consumed input bits, or use an immediate mask. The supported validity tracking permits ordinary interrupt save/restore but stops on other uncertain data flow.',
            'model',
          ),
        );
      if (cpu.data[0x61]! & 15)
        this.stop(
          finding(
            'clock-mode',
            [this.boardId],
            'The program changed the CPU clock prescaler; this circuit profile assumes 16 MHz.',
            'Use the standard Uno CPU clock configuration.',
            'model',
          ),
        );
      const mode = unsupportedUartMode(cpu.data);
      if (mode)
        this.stop(
          finding(
            'uart-mode',
            [this.boardId],
            `The program configured USART0 for ${mode}, outside the supported asynchronous profile.`,
            'Use asynchronous 5–8 data bits, none/even/odd parity and 1 or 2 stop bits (normal or double speed), as Serial.begin() does.',
            'uart',
          ),
        );
      if (this.mcuUart?.rxEnabled && logicLevel(this.reading.pins[UNO_RXD]) === null)
        this.stopUnknownRx('while the receiver is enabled');
      if (cpu.data[0x50]! & 0x0c || cpu.data[0x6f]! & 0x20 || cpu.progMem[cpu.pc] === 0x9588)
        this.stop(
          finding(
            'peripheral-unavailable',
            [this.boardId],
            'The program requested analog-comparator coupling, input-capture interrupts or sleep, outside this circuit profile.',
            'Use the supported GPIO, timer PWM and single ADC conversion operations.',
          ),
        );
      if (cpu.data[0x4c]! & 0x40 || cpu.data[0xbc]! & 4)
        this.stop(
          finding(
            'peripheral-unavailable',
            [this.boardId],
            'The program enabled SPI or I²C, which does not yet drive circuit wires.',
            'Use GPIO/ADC/PWM programs in this phase.',
          ),
        );
      // Unknown levels must not silently trigger or suppress enabled asynchronous inputs.
      for (const [port, address, enable] of [
        ['B', 0x6b, 1],
        ['C', 0x6c, 2],
        ['D', 0x6d, 4],
      ] as const)
        if (cpu.data[0x68]! & enable)
          for (let bit = 0; bit < (port === 'D' ? 8 : 6); bit++)
            if (cpu.data[address]! & (1 << bit)) this.requireDigital(`P${port}${bit}`);
      if (cpu.data[0x3d]! & 1) this.requireDigital('PD2');
      if (cpu.data[0x3d]! & 2) this.requireDigital('PD3');
      if ((cpu.data[0x45]! & 7) >= 6) this.requireDigital('PD4');
      if ((cpu.data[0x81]! & 7) >= 6) this.requireDigital('PD5');
      this.uno.step();
      this.requireHealthy();
    } catch (e) {
      this.running = false;
      if (!(e instanceof CircuitStopped))
        this.record([
          ...this.findings(),
          finding(
            'runtime-failure',
            [],
            `Execution stopped: ${e instanceof Error ? e.message : String(e)}`,
            'Reset and retry. If this repeats, simplify the program and report this model failure.',
          ),
        ]);
      return false;
    }
    return true;
  }
  start() {
    this.dirty = true;
    this.refresh();
    this.running = !this.reading.findings.some((f) => f.severity === 'error');
  }
  snapshot(): Snapshot {
    this.integrate();
    const elapsed = this.cycle - this.frameAt;
    const brightness: Record<string, number> = {};
    for (const c of this.network.project.components)
      if (c.kind === 'led')
        brightness[c.id] = Math.min(
          1,
          (elapsed
            ? (this.charge[c.id] ?? 0) / elapsed
            : Math.max(0, this.reading.amps[c.id] ?? 0)) / 0.02,
        );
    this.charge = {};
    this.frameAt = this.cycle;
    return {
      generation: this.generation,
      revision: this.revision,
      running: this.running,
      cycle: this.cycle,
      reading: this.reading,
      events: this.events,
      brightness,
      trace: this.trace,
      droppedEdges: this.droppedEdges,
      adc: this.adc,
      pressed: [...this.pressed],
      uart: {
        mcu: this.mcuUart && {
          txEnabled: this.mcuUart.txEnabled,
          rxEnabled: this.mcuUart.rxEnabled,
          format:
            this.mcuUart.txEnabled || this.mcuUart.rxEnabled
              ? formatName(this.mcuUart.format)
              : null,
          buffered: this.mcuUart.buffered,
        },
        terminals: Object.fromEntries(
          [...this.terminals].map(([id, t]) => [
            id,
            {
              baud: this.baud(id),
              transcript: t.transcript.map((e) => ({ ...e })),
              queued: t.tx?.pending ?? 0,
              sending: t.tx?.busy ?? false,
              received: t.received,
              sent: t.sent,
            },
          ]),
        ),
      },
    };
  }
}

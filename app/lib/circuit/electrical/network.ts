import type { CircuitProject } from '../../../schemas/circuit';
import { unoBoard } from '../../board';
import { circuitChipPinOfHeader as chipPinOfHeader } from './pins';
import { compileNets } from '../project';
import { terminalKey, terminalsOf } from '../catalog';
import { solve, LIMITS, deviceNodes, deviceBranches, type Circuit, type Device } from './solver';
import { NPN_PROFILE, inspectNpn, unknownNpn } from './npn';
import { finding, type Drives, type Reading, type Finding } from './types';

/** Versioned teaching profiles, not SPICE models or manufacturer guarantees. */
export const PROFILE = {
  outputOhms: 25,
  pullupOhms: 30000,
  ledDrop: 1.6,
  diodeDrop: 0.6,
  diodeOhms: 10,
  gpioAmps: 0.02,
  totalGpioAmps: 0.1,
  supplyAmps: 0.2,
  resistorWatts: 0.25,
  potWatts: 0.1,
  ledAmps: 0.02,
  diodeAmps: 0.1,
  /** Virtual UART terminal output resistance (Phase 6 specification, not a measured part). */
  uartOhms: 100,
  /** RN4 on the official Uno schematic, between D0/D1 and the USB-serial ATmega16U2. */
  usbSerialOhms: 1000,
} as const;
/** Header terminals of the Uno's USART pins (official CAD nets IO0/IO1). */
export const UNO_RXD = 'PD0',
  UNO_TXD = 'PD1';
export const logicLevel = (v: number | null | undefined): boolean | null =>
  v == null || v < -1e-8 || v > 5 + 1e-8 ? null : v <= 1.5 ? false : v >= 3 ? true : null;

export class ElectricalNetwork {
  readonly nets;
  readonly netOf = new Map<string, string>();
  readonly pinNets = new Map<string, string>();
  private connected = new Set<string>();
  constructor(readonly project: CircuitProject) {
    this.nets = compileNets(project);
    for (const n of this.nets) {
      if (n.externallyConnected) this.connected.add(n.id);
      for (const t of n.terminals) {
        this.netOf.set(terminalKey(t), n.id);
        if (project.components.find((c) => c.id === t.component)?.kind === 'uno') {
          const pin = chipPinOfHeader.get(t.terminal);
          if (pin) this.pinNets.set(pin, n.id);
        }
      }
    }
  }
  /** Nets of a UART terminal and whether its GND shares the circuit ground rail. */
  private terminals = new Map<string, ReturnType<ElectricalNetwork['describeTerminal']>>();
  terminal(id: string) {
    let t = this.terminals.get(id);
    if (!t) this.terminals.set(id, (t = this.describeTerminal(id)));
    return t;
  }
  private describeTerminal(id: string) {
    const net = (t: string) => this.netOf.get(`${id}/${t}`)!;
    const wired = (t: string) => this.connected.has(net(t));
    const board = this.project.components.find((c) => c.kind === 'uno')!;
    const ground = [...unoBoard.pinById.values()]
      .filter((p) => p.net === 'GND')
      .map((p) => this.netOf.get(`${board.id}/${p.id}`));
    return {
      tx: net('TX'),
      rx: net('RX'),
      gnd: net('GND'),
      txWired: wired('TX'),
      rxWired: wired('RX'),
      grounded: ground.includes(net('GND')),
    };
  }
  solve(
    drives: Drives = {},
    pressed = new Set<string>(),
    uartTx: Record<string, boolean> = {},
  ): Reading {
    const findings: Finding[] = [];
    const transistors: Reading['transistors'] = Object.fromEntries(
      this.project.components.filter((c) => c.kind === 'npn').map((c) => [c.id, unknownNpn()]),
    );
    const devices: Device[] = [],
      sources: Circuit['sources'] = [];
    const directions: Record<string, string> = {};
    const active = new Set(this.connected);
    // Endpoint positions are ideal contact ties; there is no artificial minimum pot resistance.
    const aliases = new Map<string, string>();
    const root = (n: string): string => (aliases.has(n) ? root(aliases.get(n)!) : n);
    const node = (id: string, t: string) => root(this.netOf.get(`${id}/${t}`)!);
    for (const c of this.project.components)
      if (c.kind === 'potentiometer') {
        const position = c.parameters.position;
        if (position === 0 || position === 1) {
          const w = node(c.id, 'wiper'),
            end = node(c.id, position === 0 ? 'a' : 'b');
          if (w !== end) aliases.set(w, end);
        }
      }
    const resistor = (id: string, a: string, b: string, ohms: number, direction: string) => {
      if (ohms === 0) return;
      // Endpoint ties avoid zero denominators. Fractional tracks use the kernel's 1 µΩ floor;
      // smaller nonzero sections are rejected explicitly rather than silently clamped.
      devices.push({ kind: 'resistor', id, a, b, ohms });
      directions[id] = direction;
      active.add(a);
      active.add(b);
    };
    const rails = new Map<string, number>();
    const board = this.project.components.find((c) => c.kind === 'uno')!;
    for (const pin of unoBoard.pinById.values()) {
      const n = node(board.id, pin.id);
      const voltage =
        pin.net === 'GND' ? 0 : pin.net === '+5V' ? 5 : pin.net === '+3V3' ? 3.3 : undefined;
      if (voltage !== undefined) {
        if (rails.has(n) && rails.get(n) !== voltage)
          findings.push(
            finding(
              'supply-short',
              [board.id, n],
              'Different supply rails are directly connected.',
              'Remove the wire joining power to ground or to another supply.',
              'uno',
            ),
          );
        rails.set(n, voltage);
      } else if (
        this.connected.has(this.netOf.get(`${board.id}/${pin.id}`)!) &&
        !chipPinOfHeader.has(pin.id)
      ) {
        findings.push(
          finding(
            'unsupported-header',
            [board.id, n],
            `${pin.label} (${pin.id}) has no electrical model in this phase.`,
            'Use the main Uno GPIO, 5 V, 3.3 V and GND terminals. Disconnect this header before running.',
            'uno',
          ),
        );
      }
    }
    for (const [n, volts] of rails) sources.push({ id: `rail:${n}`, node: n, volts });
    sources.push({ id: 'drive:5', node: '@5', volts: 5 }, { id: 'drive:0', node: '0', volts: 0 });
    // The powered, idle USB-serial chip holds its TXD high and reaches D0 through RN4 (1 kΩ).
    // Its RXD on D1 is treated as a high-impedance input, so it adds no branch.
    const rxd = this.pinNets.get(UNO_RXD);
    if (rxd)
      resistor(
        'usb-serial:d0',
        '@5',
        root(rxd),
        PROFILE.usbSerialOhms,
        'USB-serial chip TXD (idle high) → D0 through RN4 1 kΩ',
      );
    const unknownNodes = new Set<string>();
    const drivers = new Map<string, { id: string; name: string; high: boolean }[]>();
    for (const [pin, original] of this.pinNets) {
      const n = root(original),
        d = drives[pin];
      if (!d || d.mode === 'input') continue;
      const output = d.mode === 'output';
      resistor(
        `gpio:${pin}`,
        output && !d.high ? '0' : '@5',
        n,
        output ? PROFILE.outputOhms : PROFILE.pullupOhms,
        `${pin} driver → header (negative means sinking)`,
      );
      if (output)
        drivers.set(n, [
          ...(drivers.get(n) ?? []),
          { id: `gpio:${pin}`, name: `Uno ${pin}`, high: d.high },
        ]);
    }
    for (const c of this.project.components) {
      if (c.kind !== 'uart') continue;
      const t = this.terminal(c.id);
      if (!t.txWired && !t.rxWired) continue;
      if (!t.grounded)
        findings.push(
          finding(
            'uart-ground',
            [c.id, root(t.gnd)],
            `${c.label}: GND is not connected to the circuit ground, so its TX has no defined voltage relative to the Uno and its RX cannot measure the line.`,
            'Wire the terminal GND to an Uno GND pin (or a ground rail tied to it). Every serial link needs a shared reference.',
            'uart',
            'warning',
          ),
        );
      if (!t.txWired) continue;
      const tx = root(t.tx);
      if (!t.grounded) {
        unknownNodes.add(tx);
        continue;
      }
      const high = uartTx[c.id] ?? true;
      resistor(
        `uart:${c.id}:tx`,
        high ? '@5' : '0',
        tx,
        PROFILE.uartOhms,
        `${c.label} TX driver → TX net (negative means sinking)`,
      );
      drivers.set(tx, [
        ...(drivers.get(tx) ?? []),
        { id: `uart:${c.id}:tx`, name: `${c.label} TX`, high },
      ]);
    }
    for (const [n, list] of drivers)
      if (
        new Set(list.map((d) => d.high)).size > 1 ||
        list.some((d) => rails.has(n) && rails.get(n) !== (d.high ? 5 : 0))
      )
        findings.push(
          finding(
            'driver-conflict',
            [
              n,
              ...list.map((d) => d.id),
              ...list.filter((d) => d.id.startsWith('uart:')).map((d) => d.id.split(':')[1]!),
            ],
            `An output is fighting another output or a fixed supply: ${list.map((d) => `${d.name} (${d.high ? 'high' : 'low'})`).join(', ')}${rails.has(n) ? ` on the ${rails.get(n)} V rail` : ''}.`,
            list.some((d) => d.id.startsWith('uart:'))
              ? 'Serial lines must cross: terminal TX → Uno D0 (RX), terminal RX ← Uno D1 (TX). Never connect TX to TX or to a supply.'
              : 'Disconnect the conflicting drivers; configure receivers as inputs.',
            list.some((d) => d.id.startsWith('uart:')) ? 'uart' : 'gpio',
          ),
        );
    for (const c of this.project.components) {
      if (['uno', 'breadboard', 'junction'].includes(c.kind)) continue;
      if (c.kind === 'uart') {
        if (!terminalsOf(c).some((t) => this.connected.has(this.netOf.get(`${c.id}/${t.id}`)!)))
          findings.push(
            finding(
              'unconnected-part',
              [c.id],
              `${c.label} has no external connections.`,
              'Wire TX → Uno D0 (RX), RX → Uno D1 (TX) and GND → Uno GND to use it.',
              'uart',
              'warning',
            ),
          );
        continue; // its TX driver was added above; its RX is a high-impedance input
      }
      const connected = terminalsOf(c).some((t) =>
        this.connected.has(this.netOf.get(`${c.id}/${t.id}`)!),
      );
      if (!connected) {
        findings.push(
          finding(
            'unconnected-part',
            [c.id],
            `${c.label} has no external connections.`,
            'Wire its named terminals when you want it to participate.',
            'model',
            'warning',
          ),
        );
        continue;
      }
      const n = (t: string) => node(c.id, t);
      switch (c.kind) {
        case 'resistor':
          resistor(c.id, n('a'), n('b'), c.parameters.ohms, 'A → B');
          break;
        case 'potentiometer': {
          resistor(
            `${c.id}:a`,
            n('a'),
            n('wiper'),
            c.parameters.ohms * c.parameters.position,
            'A → Wiper',
          );
          resistor(
            `${c.id}:b`,
            n('wiper'),
            n('b'),
            c.parameters.ohms * (1 - c.parameters.position),
            'Wiper → B',
          );
          break;
        }
        case 'pushbutton':
          if (pressed.has(c.id)) resistor(c.id, n('1'), n('3'), 1, '1/2 → 3/4');
          break;
        case 'npn': {
          const affected = [c.id, n('base'), n('collector'), n('emitter')];
          const missing = terminalsOf(c).filter(
            (t) => !this.connected.has(this.netOf.get(`${c.id}/${t.id}`)!),
          );
          if (missing.length)
            findings.push(
              finding(
                'npn-disconnected',
                affected,
                `${c.label}: ${missing.map((t) => t.label).join(', ')} has no external connection.`,
                'Wire Base through a current-limiting resistor, Collector to the load, and Emitter to GND. A loose transistor terminal has no dependable switching state.',
                'npn',
              ),
            );
          if (rails.get(n('emitter')) !== 0)
            findings.push(
              finding(
                'npn-emitter',
                affected,
                `${c.label}: Emitter is not tied directly to GND; this is outside the grounded-emitter switching profile.`,
                'Check the named terminals: the referenced 2N3904 uses 1 Emitter, 2 Base, 3 Collector. Connect Emitter to circuit GND. Emitter followers, emitter resistors and reverse operation are not validated here.',
                'npn',
              ),
            );
          if (n('collector') === n('emitter') || n('base') === n('collector'))
            findings.push(
              finding(
                'npn-terminal-short',
                affected,
                `${c.label}: Collector shares a net with Base or Emitter.`,
                'Separate the named terminals and check breadboard tie strips. A bypassed collector or diode-connected transistor is outside this switching profile.',
                'npn',
              ),
            );
          if (n('base') === n('emitter'))
            findings.push(
              finding(
                'npn-base-grounded',
                affected,
                `${c.label}: Base and Emitter share a net, holding the switch off.`,
                'If switching was intended, separate Base from Emitter and drive Base through a resistor.',
                'npn',
                'warning',
              ),
            );
          if (
            rails.get(n('base'))! > 0 ||
            [...this.pinNets.values()].some((pin) => root(pin) === n('base'))
          )
            findings.push(
              finding(
                'npn-base-resistor',
                affected,
                `${c.label}: Base is directly connected to a supply or GPIO net.`,
                'Add a series base resistor before driving high; the nominal internal base resistance is not a replacement for current limiting.',
                'npn',
                'warning',
              ),
            );
          devices.push({
            kind: 'npn',
            id: c.id,
            base: n('base'),
            collector: n('collector'),
            emitter: n('emitter'),
            beta: NPN_PROFILE.beta,
            vbe: NPN_PROFILE.vbe,
            vce: NPN_PROFILE.vce,
            baseOhms: NPN_PROFILE.baseOhms,
            onOhms: NPN_PROFILE.onOhms,
          });
          directions[c.id] = 'Collector → Emitter';
          directions[`${c.id}:base`] = 'Base → Emitter';
          directions[`${c.id}:emitter`] = 'Emitter → circuit (base + collector)';
          break;
        }
        case 'led':
        case 'diode':
          devices.push({
            kind: 'diode',
            id: c.id,
            a: n('anode'),
            b: n('cathode'),
            drop: c.kind === 'led' ? PROFILE.ledDrop : PROFILE.diodeDrop,
            ohms: PROFILE.diodeOhms,
          });
          directions[c.id] = 'Anode → Cathode';
          active.add(n('anode'));
          active.add(n('cathode'));
          break;
        default:
          findings.push(
            finding(
              'unsupported-component',
              [c.id],
              `${c.label}: ${c.kind} simulation is not available in this phase.`,
              'Disconnect this part to run the circuit.',
            ),
          );
      }
    }
    const volts: Reading['volts'] = {},
      amps: Reading['amps'] = {},
      pins: Reading['pins'] = {};
    const allNodes = new Set([...active].map(root));
    sources.forEach((s) => allNodes.add(s.node));
    devices.flatMap(deviceNodes).forEach((n) => allNodes.add(n));
    const fail = () => {
      this.nets.forEach((n) => {
        volts[n.id] = null;
      });
      this.pinNets.forEach((_, p) => {
        pins[p] = null;
      });
      devices.forEach((d) => {
        deviceBranches(d).forEach((branch) => {
          amps[branch.id] = null;
        });
        if (d.kind === 'npn') amps[`${d.id}:emitter`] = null;
      });
      return { volts, amps, pins, directions, findings, transistors };
    };
    const branchCount = devices.flatMap(deviceBranches).length;
    if (allNodes.size > LIMITS.nodes || branchCount > LIMITS.devices) {
      findings.push(
        finding(
          'capacity',
          [],
          `This circuit needs ${allNodes.size} nodes and ${branchCount} branches; the limits are 32 and 64, including MCU drivers.`,
          'Reduce the active circuit size. Unused breadboard holes do not consume this budget.',
        ),
      );
    }
    if (findings.some((f) => f.severity === 'error')) return fail();
    // Solve disconnected islands separately, so one floating lead cannot erase another circuit's readings.
    const groups = new Map<string, Set<string>>();
    const parent = new Map([...allNodes].map((n) => [n, n]));
    const find = (n: string): string => (parent.get(n) === n ? n : find(parent.get(n)!));
    for (const d of devices) {
      const nodes = deviceNodes(d);
      for (const n of nodes.slice(1)) parent.set(find(nodes[0]!), find(n));
    }
    for (const n of allNodes) {
      const key = find(n);
      if (!groups.has(key)) groups.set(key, new Set());
      groups.get(key)!.add(n);
    }
    const solved: Record<string, number | null> = {};
    for (const group of groups.values()) {
      const branches = devices.filter((d) => group.has(deviceNodes(d)[0]!));
      const result = solve({
        sources: sources.filter((s) => group.has(s.node)),
        devices: branches,
        probes: [...group],
      });
      for (const n of group) solved[n] = unknownNodes.has(n) ? null : (result.volts?.[n] ?? null);
      branches.forEach((d) => {
        deviceBranches(d).forEach((branch) => {
          amps[branch.id] =
            unknownNodes.has(branch.a) || unknownNodes.has(branch.b)
              ? null
              : (result.amps?.[branch.id] ?? null);
        });
        if (d.kind === 'npn') {
          const ib = amps[`${d.id}:base`],
            ic = amps[d.id];
          amps[`${d.id}:emitter`] = ib == null || ic == null ? null : ib + ic;
        }
      });
      for (const d of result.diagnostics) {
        // Zero diode current is a normal OFF state. Reverse polarity is reported below instead.
        if (d.code === 'not-conducting' || d.code === 'base-limited') continue;
        findings.push(
          finding(
            d.code,
            d.affected,
            d.observation,
            d.hint,
            devices.some((part) => part.kind === 'npn' && d.affected.includes(part.id))
              ? 'npn'
              : 'model',
            d.code === 'underdetermined' ? 'warning' : d.severity,
          ),
        );
      }
    }
    this.nets.forEach((n) => {
      volts[n.id] = solved[root(n.id)] ?? null;
    });
    this.pinNets.forEach((n, p) => {
      pins[p] = volts[n] ?? null;
    });
    for (const [pin, v] of Object.entries(pins)) {
      if (v !== null && (v < -1e-8 || v > 5 + 1e-8))
        findings.push(
          finding(
            'pin-range',
            [`gpio:${pin}`, this.pinNets.get(pin)!],
            `${pin} is at ${v.toFixed(4)} V, outside the supported 0–5 V range.`,
            'Check power and ground before sampling this input.',
            'gpio',
          ),
        );
      const current = Math.abs(amps[`gpio:${pin}`] ?? 0);
      if (drives[pin]?.mode === 'output' && current > PROFILE.gpioAmps + 1e-9)
        findings.push(
          finding(
            'gpio-current',
            [`gpio:${pin}`, this.pinNets.get(pin)!],
            `${pin} carries ${(current * 1000).toFixed(2)} mA; the Uno limit used here is 20 mA.`,
            'Add or increase series resistance, or reduce the load.',
            'uno',
          ),
        );
      if (v !== null && logicLevel(v) === null && drives[pin]?.mode !== 'output')
        findings.push(
          finding(
            'indeterminate-input',
            [`gpio:${pin}`, this.pinNets.get(pin)!],
            `${pin} is at ${v.toFixed(3)} V, between guaranteed digital levels.`,
            'An analog signal may be intentional. Use ADC sampling, or provide a clear digital level before digital reads.',
            'gpio',
            'warning',
          ),
        );
    }
    const total = Object.entries(amps)
      .filter(([id]) => id.startsWith('gpio:'))
      .reduce((n, [, a]) => n + Math.abs(a ?? 0), 0);
    if (total > PROFILE.totalGpioAmps)
      findings.push(
        finding(
          'gpio-total',
          [board.id],
          'Total absolute GPIO current exceeds the conservative 100 mA model budget.',
          'Reduce simultaneous loads. This model budget is below the MCU package limit and avoids relying on port-group exceptions.',
          'gpio',
        ),
      );
    for (const [n, voltage] of rails)
      if (voltage > 0) {
        let current = 0;
        for (const branch of devices.flatMap(deviceBranches)) {
          const a = amps[branch.id];
          if (a == null) continue;
          if (branch.a === n) current += a;
          if (branch.b === n) current -= a;
        }
        const limit = voltage === 3.3 ? 0.05 : PROFILE.supplyAmps;
        if (Math.abs(current) > limit)
          findings.push(
            finding(
              'supply-current',
              [board.id, n],
              `${voltage} V rail carries ${(current * 1000).toFixed(2)} mA, exceeding this model's ${limit * 1000} mA budget.`,
              'Increase resistance or reduce the connected load. Internal power selection and heating are not simulated.',
              'uno',
            ),
          );
      }
    for (const c of this.project.components) {
      const n = (t: string) => solved[node(c.id, t)];
      if (c.kind === 'npn' && devices.some((d) => d.id === c.id)) {
        const result = inspectNpn(
          c.label,
          [c.id, node(c.id, 'base'), node(c.id, 'collector'), node(c.id, 'emitter')],
          n('base'),
          n('collector'),
          n('emitter'),
          amps[`${c.id}:base`],
          amps[c.id],
        );
        transistors[c.id] = result.reading;
        findings.push(...result.findings);
      }
      if (c.kind === 'resistor' || c.kind === 'potentiometer') {
        const branches = devices.filter((d) => d.id === c.id || d.id.startsWith(`${c.id}:`));
        for (const d of branches)
          if (d.kind === 'resistor') {
            const i = amps[d.id];
            const power = i == null ? null : i * i * d.ohms;
            const fraction = c.kind === 'potentiometer' ? d.ohms / c.parameters.ohms : 1;
            const limit =
              c.kind === 'resistor' ? PROFILE.resistorWatts : PROFILE.potWatts * fraction;
            if (power !== null && power > limit)
              findings.push(
                finding(
                  'passive-power',
                  [c.id],
                  `${c.label} exceeds the teaching profile's ${limit.toPrecision(3)} W track/branch budget (${power.toPrecision(3)} W).`,
                  'Increase resistance or reduce voltage. These virtual ratings do not certify the physical package.',
                  'passive',
                ),
              );
          }
      }
      if (c.kind === 'led' || c.kind === 'diode') {
        const a = n('anode'),
          b = n('cathode'),
          i = amps[c.id];
        if (a != null && b != null && a < b - 1e-8)
          findings.push(
            finding(
              'reverse-bias',
              [c.id],
              `${c.label} is reverse biased by ${(b - a).toFixed(3)} V and does not conduct in this model.`,
              'If forward conduction was intended, swap anode and cathode. Reverse leakage and breakdown are not modeled.',
              c.kind,
              'warning',
            ),
          );
        const limit = c.kind === 'led' ? PROFILE.ledAmps : PROFILE.diodeAmps;
        if (i != null && i > limit + 1e-9)
          findings.push(
            finding(
              'junction-current',
              [c.id],
              `${c.label} carries ${(i * 1000).toFixed(2)} mA, above this profile's ${limit * 1000} mA operating envelope.`,
              'Add or increase series resistance before running.',
              c.kind,
            ),
          );
      }
    }
    return { volts, amps, pins, directions, findings, transistors };
  }
}

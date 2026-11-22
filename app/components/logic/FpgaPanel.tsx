import { NextPNRViewer } from 'nextpnr-viewer';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { fpgaClient } from '../../lib/fpga/client';
import { DEVICE, type FpgaPlacement } from '../../lib/fpga/flow';
import type { YosysClient } from '../../lib/logic/yosysClient';

type Outcome =
  | { kind: 'placed'; placement: FpgaPlacement; ms: number }
  | { kind: 'failed'; stage: 'yosys' | 'nextpnr'; log: string };

const mb = (n: number) => (n / 1e6).toFixed(1);

/** Reads a design token from the page, so the viewer follows light and dark like the rest. */
const token = (name: string, fallback: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

/** The FPGA's fabric with the placed and routed design, drawn by nextpnr-viewer. */
function FabricView({ routed }: { routed: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const viewer = new NextPNRViewer(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      createToggles: false,
      sidebarWidth: 0,
      chip: { family: 'ice40', device: 'hx1k' },
      colors: {
        active: token('--ink', '#1b1c1e'),
        inactive: token('--line', '#c9cbc6'),
        frame: token('--ink-muted', '#6b6e6a'),
        background: token('--paper', '#ffffff'),
        critical: token('--error', '#b4361f'),
        highlight: token('--gold', '#d6ae4a'),
        selected: token('--gold', '#d6ae4a'),
      },
    });
    void viewer.render().then(() => viewer.showJson(JSON.parse(routed)));
    return () => viewer.destroy();
  }, [routed]);
  return <div ref={host} className="fpga-fabric" aria-hidden="true" />;
}

/**
 * The "On an FPGA" tab: the built module mapped to an iCE40 HX1K's logic cells by Yosys, placed
 * and routed by nextpnr, drawn on the chip's fabric, with what it uses, how fast it can run and
 * which package pin each port landed on.
 */
export default function FpgaPanel({
  yosys,
  source,
  top,
}: {
  yosys: YosysClient;
  /** The module's source as last built, and its top module; null until a build succeeds. */
  source: string | null;
  top: string | null;
}) {
  const client = fpgaClient();
  const state = useSyncExternalStore(client.subscribe, client.getState);
  const [busy, setBusy] = useState<'yosys' | 'nextpnr' | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const place = async () => {
    if (!source || !top || busy) return;
    const t0 = performance.now();
    setOutcome(null);
    setBusy('yosys');
    const synth = await yosys.ice40(source, top);
    if (!synth.json) {
      setBusy(null);
      setOutcome({ kind: 'failed', stage: 'yosys', log: synth.log });
      return;
    }
    setBusy('nextpnr');
    const { placement, log } = await client.place(synth.json);
    setBusy(null);
    setOutcome(
      placement
        ? { kind: 'placed', placement, ms: performance.now() - t0 }
        : { kind: 'failed', stage: 'nextpnr', log },
    );
  };

  const status =
    busy === 'yosys'
      ? 'Mapping the module to the iCE40’s logic cells…'
      : busy === 'nextpnr'
        ? state.kind === 'loading' && state.total
          ? `Loading nextpnr… ${mb(state.done)} of ${mb(state.total)} MB`
          : 'Placing and routing…'
        : outcome?.kind === 'placed'
          ? `Placed and routed in ${(outcome.ms / 1000).toFixed(1)} s.`
          : outcome?.kind === 'failed'
            ? outcome.stage === 'yosys'
              ? 'Yosys could not map the module to the iCE40.'
              : 'nextpnr could not place and route the module.'
            : '';

  return (
    <div className="fpga-panel">
      <div className="code-bar">
        <span className="run-buttons">
          <button
            type="button"
            className="run-primary"
            disabled={!source || !!busy}
            onClick={() => void place()}
          >
            Place on the FPGA
          </button>
        </span>
        <span
          className={`muted fpga-status${outcome?.kind === 'failed' ? ' fail' : ''}`}
          role="status"
        >
          {status ||
            (source
              ? `Puts the built module on an ${DEVICE.name} (${DEVICE.package}, as on Lattice’s iCEstick). The first time loads nextpnr, about 12 MB.`
              : 'Build the module first.')}
        </span>
      </div>
      {busy === 'nextpnr' && state.kind === 'loading' && state.total > 0 && (
        <progress
          className="sim-editor-progress"
          max={state.total}
          value={state.done}
          aria-label="nextpnr download"
        />
      )}

      {outcome?.kind === 'failed' && (
        <details open>
          <summary>What {outcome.stage === 'yosys' ? 'Yosys' : 'nextpnr'} said</summary>
          <pre className="logic-yosys mono">{outcome.log.trim()}</pre>
        </details>
      )}

      {outcome?.kind === 'placed' && (
        <div className="fpga-result">
          <FabricView routed={outcome.placement.routed} />
          <div className="fpga-facts">
            <table className="fpga-table">
              <caption>What it uses</caption>
              <thead>
                <tr>
                  <th scope="col">Resource</th>
                  <th scope="col">Used</th>
                  <th scope="col">On the chip</th>
                </tr>
              </thead>
              <tbody>
                {outcome.placement.use.map((u) => (
                  <tr key={u.id}>
                    <th scope="row">{u.label}</th>
                    <td className="mono">{u.used}</td>
                    <td className="mono">{u.available}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {outcome.placement.fmax.map((f) => (
              <p key={f.clock}>
                The clock <span className="mono">{f.clock}</span> can run at up to{' '}
                <span className="mono">{f.mhz} MHz</span>.
              </p>
            ))}
            <table className="fpga-table">
              <caption>Where the ports went</caption>
              <thead>
                <tr>
                  <th scope="col">Port</th>
                  <th scope="col">Package pin</th>
                </tr>
              </thead>
              <tbody>
                {outcome.placement.pins.map((p) => (
                  <tr key={p.port}>
                    <th scope="row" className="mono">
                      {p.port}
                    </th>
                    <td className="mono">{p.pin ?? p.site}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

import { Circuit } from 'digitaljs';
import { useEffect, useRef } from 'react';
import { LogicRun, type DjsCircuitLike, type Port } from '../../lib/logic/circuit';
import type { DigitalJsCircuit } from '../../lib/logic/synth';
import './circuit.css';

type Paper = {
  on(e: string, f: () => void): void;
  scale(s: number): void;
  fitToContent(o: object): void;
  getComputedSize(): { width: number; height: number };
  fixed(b: boolean): void;
  remove(): void;
};

/**
 * DigitalJS opens a window for a sub-module or a memory's contents. Its default needs jQuery UI's
 * theme; this puts the same content in a native dialog instead.
 */
function openWindow(
  _type: string,
  div: { get(i: 0): HTMLElement; attr(n: 'title'): string | undefined },
  closed: () => void,
) {
  const content = div.get(0);
  const dialog = document.createElement('dialog');
  dialog.className = 'logic-window';
  const bar = document.createElement('div');
  bar.className = 'logic-window-bar';
  const h = document.createElement('h2');
  h.textContent = div.attr('title') ?? '';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'button-secondary';
  close.textContent = 'Close';
  close.onclick = () => dialog.close();
  bar.append(h, close);
  dialog.append(bar, content);
  dialog.addEventListener('close', () => {
    closed();
    dialog.remove();
  });
  document.body.append(dialog);
  dialog.showModal();
}

/**
 * DigitalJS puts HTML number boxes and number-base menus inside the drawing with no labels; name
 * them after their port so screen readers can tell them apart.
 */
function labelControls(root: HTMLElement) {
  for (const g of root.querySelectorAll<SVGGElement>('g[data-type]')) {
    const name = g.querySelector('text.label')?.textContent?.trim();
    if (!name) continue;
    g.querySelectorAll('input').forEach((el) =>
      el.setAttribute('aria-label', `${name}, in the circuit`),
    );
    g.querySelectorAll('select').forEach((el) =>
      el.setAttribute('aria-label', `Number base of ${name}`),
    );
  }
}

/**
 * The circuit Yosys made, drawn by DigitalJS. Inputs can be clicked here or set below; the
 * wires show each signal's level as it settles.
 */
export default function CircuitView({
  circuit,
  ports,
  title,
  onRun,
}: {
  circuit: DigitalJsCircuit;
  ports: Port[];
  title: string;
  onRun: (run: LogicRun | null) => void;
}) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = document.createElement('div');
    host.current!.replaceChildren(el);
    host.current!.dataset.ready = 'false';
    const c = new Circuit(circuit, {
      layoutEngine: 'dagre',
      windowCallback: openWindow,
    }) as unknown as DjsCircuitLike & {
      displayOn(el: HTMLElement): Paper;
      shutdown(): void;
    };
    const paper = c.displayOn(el);
    // Gates stay where the layout put them; only the inputs respond to clicks.
    paper.fixed(true);
    // Fit the circuit to the panel: enlarged when small (up to 1.8×), shrunk when wide.
    let base: { width: number; height: number } | null = null;
    const fit = () => {
      const box = host.current;
      if (!box || !base) return;
      const roomW = box.clientWidth - 32;
      const roomH = box.clientHeight - 32;
      if (roomW <= 0 || roomH <= 0) return;
      const s = Math.max(0.5, Math.min(1.8, roomW / base.width, roomH / base.height));
      paper.scale(s);
      paper.fitToContent({ padding: 16 * s, allowNewOrigin: 'any' });
    };
    paper.on('render:done', () => {
      if (host.current) labelControls(host.current);
      if (base || !host.current) return;
      // DigitalJS has just sized the paper to its content at scale 1.
      base = paper.getComputedSize();
      fit();
      host.current.dataset.ready = 'true';
    });
    const resize = new ResizeObserver(fit);
    resize.observe(host.current!);
    const run = new LogicRun(c, ports);
    onRun(run);
    return () => {
      resize.disconnect();
      onRun(null);
      run.dispose();
      c.shutdown();
      paper.remove();
    };
  }, [circuit, ports, onRun]);

  return (
    <figure className="logic-circuit-figure">
      <figcaption className="visually-hidden">
        Circuit diagram of {title}. Its inputs and outputs are also listed under the circuit.
      </figcaption>
      <div ref={host} className="logic-circuit-paper" />
    </figure>
  );
}

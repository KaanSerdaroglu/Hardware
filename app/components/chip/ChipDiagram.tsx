import { useMemo } from 'react';
import { isPortPin } from '../../lib/chipPins';
import type { ChipBlock, ChipIndex, ChipPin } from '../../lib/chips';
import type { BlockState } from '../../lib/sim/trace';
import type { PinFrame } from '../../lib/sim/constants';
import { levelText } from './levels';

type Props = {
  index: ChipIndex;
  /** Arduino's name for each pin, by package number ("D13", "A0"), shown under the pin name. */
  arduino?: Map<number, string>;
  /** Live pin levels from the simulation, by pin name ("PB5"). */
  levels?: Map<string, PinFrame>;
  /** Live block states from the tracer: off, on (switched on) or active (did something). */
  blockStates?: Map<string, BlockState>;
  /** Changes every frame, so an active block's pulse restarts. */
  pulse?: number;
  /** The last interrupt routine the CPU entered, shown on the interrupts block. */
  lastVector?: string | null;
  selectedBlock: string | null;
  selectedPin: number | null;
  hoveredBlock: string | null;
  onSelectBlock: (id: string) => void;
  onSelectPin: (number: number) => void;
  onHoverBlock: (id: string | null) => void;
};

// Grid geometry (SVG units). The chip model places blocks on a 12-column grid.
const COLS = 12;
const CELL_W = 74;
const CELL_H = 70;
const GAP = 10;
const PAD = 20; // inside the die, around the blocks
const BUS_H = 34; // the data bus runs between rows 1 and 2
const PIN_LEN = 12;
const PIN_W = 20;
const LABEL = 44; // room for pin labels outside the die
const NAME_SIZE = 17;

type Edge = 'top' | 'right' | 'bottom' | 'left';
type PlacedPin = { pin: ChipPin; x: number; y: number; edge: Edge };

const rowY = (r: number) => PAD + r * CELL_H + (r >= 2 ? BUS_H : 0);
const colX = (c: number) => PAD + c * CELL_W;

function blockRect(b: ChipBlock) {
  const { x, y, w, h } = b.layout;
  const top = rowY(y);
  // A block that ends above the bus stops before it.
  const bottom = PAD + (y + h) * CELL_H + (y + h > 2 ? BUS_H : 0) - GAP;
  return { x: colX(x), y: top, w: w * CELL_W - GAP, h: bottom - top };
}

/**
 * Puts each pin on the die edge next to the block that owns it: port pins under their port,
 * other pins (supply, AREF) beside the first block that lists them.
 */
function placePins(index: ChipIndex, dieW: number, dieH: number): PlacedPin[] {
  const owner = (pin: ChipPin) => {
    const users = index.blocksByPin.get(pin.name) ?? [];
    return (isPortPin(pin.name) ? users.find((b) => b.kind === 'gpio') : undefined) ?? users[0];
  };
  const groups = new Map<string, { block: ChipBlock; edge: Edge; pins: ChipPin[] }>();
  for (const pin of index.chip.pins) {
    const block = owner(pin);
    if (!block) continue;
    const { x, y, w } = block.layout;
    // Ports along the bottom, like the datasheet's block diagram; others on the nearest edge.
    const edge: Edge =
      block.kind === 'gpio' ? 'bottom' : y === 0 ? 'top' : x + w === COLS ? 'right' : 'left';
    const key = `${block.id}:${edge}`;
    const g = groups.get(key) ?? { block, edge, pins: [] };
    g.pins.push(pin);
    groups.set(key, g);
  }
  const placed: PlacedPin[] = [];
  for (const { block, edge, pins } of groups.values()) {
    // Port pins in bit order, others in package order.
    pins.sort((a, b) =>
      isPortPin(a.name) && isPortPin(b.name) ? a.name.localeCompare(b.name) : a.number - b.number,
    );
    const r = blockRect(block);
    const horizontal = edge === 'top' || edge === 'bottom';
    // Too many pins for the block's own side (the RP2040's 30 GPIOs): spread along the whole edge.
    const crowded = pins.length * PIN_W > (horizontal ? r.w : r.h);
    const start = crowded ? PAD : horizontal ? r.x : r.y;
    const length = crowded ? (horizontal ? dieW : dieH) - 2 * PAD : horizontal ? r.w : r.h;
    pins.forEach((pin, i) => {
      const along = start + (length * (i + 0.5)) / pins.length;
      if (edge === 'bottom') placed.push({ pin, edge, x: along, y: dieH });
      else if (edge === 'top') placed.push({ pin, edge, x: along, y: 0 });
      else if (edge === 'right') placed.push({ pin, edge, x: dieW, y: along });
      else placed.push({ pin, edge, x: 0, y: along });
    });
  }
  return placed;
}

/** Splits a block name over two lines when it is too wide for its box (approximate width). */
function nameLines(name: string, width: number): string[] {
  if (name.length * NAME_SIZE * 0.56 <= width) return [name];
  const words = name.split(' ');
  let best = [name];
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const diff = Math.abs(a.length - b.length);
    if (diff < bestDiff) [best, bestDiff] = [[a, b], diff];
  }
  return best;
}

export function ChipDiagram({
  index,
  arduino,
  levels,
  blockStates,
  pulse = 0,
  lastVector = null,
  selectedBlock,
  selectedPin,
  hoveredBlock,
  onSelectBlock,
  onSelectPin,
  onHoverBlock,
}: Props) {
  const { chip } = index;
  const rows = Math.max(...chip.blocks.map((b) => b.layout.y + b.layout.h));
  const dieW = PAD * 2 + COLS * CELL_W - GAP;
  const dieH = rowY(rows) - GAP + PAD;
  const pins = useMemo(() => placePins(index, dieW, dieH), [index, dieW, dieH]);
  const busY = rowY(2) - BUS_H / 2 - GAP / 2;
  // Leave room outside the die only on the edges that have pins.
  const edges = new Set(pins.map((p) => p.edge));
  const out = (e: Edge) => (edges.has(e) ? LABEL + PIN_LEN : 8);
  const viewBox = [
    -out('left'),
    -out('top'),
    dieW + out('left') + out('right'),
    dieH + out('top') + out('bottom'),
  ].join(' ');

  const block = selectedBlock ? index.blockById.get(selectedBlock) : undefined;
  const pinOfSelection = selectedPin ? index.pinByNumber.get(selectedPin) : undefined;
  const litPins = new Set(block?.pins ?? []);
  const blocksOfPin = new Set(
    (pinOfSelection ? (index.blocksByPin.get(pinOfSelection.name) ?? []) : []).map((b) => b.id),
  );

  return (
    <svg
      className="chip-diagram"
      viewBox={viewBox}
      role="img"
      aria-label={`Block diagram of the ${chip.name}. The list of blocks gives keyboard access to the same blocks.`}
    >
      <rect className="chip-die" x={0} y={0} width={dieW} height={dieH} rx={10} />

      <g className="chip-bus" aria-hidden="true">
        <line x1={PAD} x2={dieW - PAD} y1={busY - 4} y2={busY - 4} />
        <line x1={PAD} x2={dieW - PAD} y1={busY + 4} y2={busY + 4} />
        <text x={dieW / 2} y={busY + 0.5} dominantBaseline="middle" textAnchor="middle">
          {chip.bus ?? 'Data bus'}
        </text>
      </g>

      {pins.map(({ pin, x, y, edge }) => {
        const lit = litPins.has(pin.name) || pin.number === selectedPin;
        const horizontal = edge === 'top' || edge === 'bottom';
        const out = edge === 'bottom' || edge === 'right' ? 1 : -1;
        const rx = horizontal ? x - PIN_W / 2 : out > 0 ? x : x - PIN_LEN;
        const ry = horizontal ? (out > 0 ? y : y - PIN_LEN) : y - PIN_W / 2;
        const lx = horizontal ? x : x + out * (PIN_LEN + 4);
        const ly = horizontal ? y + out * (PIN_LEN + 4) : y;
        return (
          <g
            key={pin.number}
            className={`chip-pin${lit ? ' lit' : ''}${pin.number === selectedPin ? ' selected' : ''}`}
            data-pin={pin.number}
            onClick={() => onSelectPin(pin.number)}
          >
            <title>{`${pin.name}, pin ${pin.number}${pin.functions.length ? ` (${pin.functions.join(', ')})` : ''}`}</title>
            <rect
              x={rx}
              y={ry}
              width={horizontal ? PIN_W : PIN_LEN}
              height={horizontal ? PIN_LEN : PIN_W}
              rx={2}
            />
            <text
              x={lx}
              y={ly}
              textAnchor={horizontal ? 'middle' : out > 0 ? 'start' : 'end'}
              dominantBaseline={horizontal ? (out > 0 ? 'hanging' : 'alphabetic') : 'middle'}
            >
              {pin.name}
            </text>
            {levelText(levels?.get(pin.name), true) && (
              <text
                className={`chip-pin-level ${levelText(levels?.get(pin.name), true)!.kind}`}
                x={horizontal ? x : x - out * 12}
                y={horizontal ? y - out * 12 : y}
                textAnchor="middle"
                dominantBaseline="middle"
              >
                {levelText(levels?.get(pin.name), true)!.text}
              </text>
            )}
            {arduino?.get(pin.number) && (
              <text
                className="chip-pin-arduino"
                x={lx}
                y={horizontal ? ly + out * 16 : ly + 15}
                textAnchor={horizontal ? 'middle' : out > 0 ? 'start' : 'end'}
                dominantBaseline={horizontal ? (out > 0 ? 'hanging' : 'alphabetic') : 'middle'}
              >
                {arduino.get(pin.number)}
              </text>
            )}
          </g>
        );
      })}

      {chip.blocks.map((b) => {
        const r = blockRect(b);
        const state =
          b.id === selectedBlock
            ? ' selected'
            : blocksOfPin.has(b.id)
              ? ' related'
              : b.id === hoveredBlock
                ? ' hovered'
                : '';
        const sim = blockStates?.get(b.id);
        return (
          <g
            key={b.id}
            className={`chip-block kind-${b.kind}${state}${sim ? ` sim-${sim}` : ''}`}
            data-block={b.id}
            onClick={() => onSelectBlock(b.id)}
            onPointerEnter={() => onHoverBlock(b.id)}
            onPointerLeave={() => onHoverBlock(null)}
          >
            <title>{b.summary}</title>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={6} />
            {sim === 'active' && (
              <rect
                key={pulse}
                className="chip-block-pulse"
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                rx={6}
              />
            )}
            {nameLines(b.name, r.w - 24).map((line, i) => (
              <text key={i} x={r.x + 12} y={r.y + 26 + i * 20} className="chip-block-name">
                {line}
              </text>
            ))}
            {b.id === 'interrupts' && lastVector && blockStates && (
              <text x={r.x + 12} y={r.y + r.h - 10} className="chip-block-vector">
                {lastVector}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

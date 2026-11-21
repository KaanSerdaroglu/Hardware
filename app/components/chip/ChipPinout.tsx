import type { ChipIndex } from '../../lib/chips';
import type { PinFrame } from '../../lib/sim/constants';
import { levelText } from './levels';

type Props = {
  index: ChipIndex;
  /** Arduino's name for each pin, by package number ("D13", "A0"). */
  arduino: Map<number, string>;
  /** Live pin levels from the simulation, by pin name ("PB5"). */
  levels?: Map<string, PinFrame>;
  selectedBlock: string | null;
  selectedPin: number | null;
  onSelectPin: (number: number) => void;
};

// The DIP package seen from the top, as the datasheet draws it: pin 1 at the top left next to
// the notch, pins counting down the left side and back up the right side.
const PITCH = 32;
const BODY_W = 190;
const TAB = 14;
const TOP = 34;
const COLUMN = { name: 8, arduino: 58, functions: 118 };
const SIDE = 340; // room for the labels on each side

export function ChipPinout({
  index,
  arduino,
  levels,
  selectedBlock,
  selectedPin,
  onSelectPin,
}: Props) {
  const { chip } = index;
  const count = chip.pins.length;
  const perSide = count / 2;
  const bodyH = TOP * 2 + (perSide - 1) * PITCH;
  const block = selectedBlock ? index.blockById.get(selectedBlock) : undefined;
  const lit = new Set(block?.pins ?? []);

  return (
    <svg
      className="chip-pinout"
      viewBox={`${-SIDE} -12 ${BODY_W + SIDE * 2} ${bodyH + 24}`}
      role="img"
      aria-label={`Pinout of the ${chip.name}, ${chip.package}, seen from the top. Pick a pin for details.`}
    >
      <rect className="pinout-body" x={0} y={0} width={BODY_W} height={bodyH} rx={6} />
      <path
        className="pinout-notch"
        d={`M ${BODY_W / 2 - 16} 0 A 16 16 0 0 0 ${BODY_W / 2 + 16} 0`}
      />
      <circle className="pinout-dot" cx={22} cy={20} r={5} />
      <text
        className="pinout-chip-name"
        x={BODY_W / 2}
        y={bodyH / 2}
        textAnchor="middle"
        dominantBaseline="middle"
        transform={`rotate(-90 ${BODY_W / 2} ${bodyH / 2})`}
      >
        {chip.name}
      </text>

      {chip.pins.map((pin) => {
        const left = pin.number <= perSide;
        const row = left ? pin.number - 1 : count - pin.number;
        const y = TOP + row * PITCH;
        const edge = left ? 0 : BODY_W;
        const out = left ? -1 : 1;
        const anchor = left ? 'end' : 'start';
        const at = (dx: number) => edge + out * (TAB + dx);
        const state = `${lit.has(pin.name) || pin.number === selectedPin ? ' lit' : ''}${pin.number === selectedPin ? ' selected' : ''}`;
        return (
          <g
            key={pin.number}
            className={`pinout-pin${state}`}
            data-pin={pin.number}
            onClick={() => onSelectPin(pin.number)}
          >
            <title>{`Pin ${pin.number}: ${pin.name}`}</title>
            {/* A wide invisible target outside the package, so the whole label row can be clicked. */}
            <rect
              className="pinout-hit"
              x={left ? -SIDE + 8 : BODY_W}
              y={y - PITCH / 2}
              width={SIDE - 8}
              height={PITCH}
            />
            <rect
              className="pinout-tab"
              x={left ? -TAB : BODY_W}
              y={y - 6}
              width={TAB}
              height={12}
              rx={2}
            />
            <text
              className="pinout-number"
              x={left ? 12 : BODY_W - 12}
              y={y}
              textAnchor={left ? 'start' : 'end'}
              dominantBaseline="middle"
            >
              {pin.number}
            </text>
            {levelText(levels?.get(pin.name)) && (
              <text
                className={`pinout-level ${levelText(levels?.get(pin.name))!.kind}`}
                x={left ? 40 : BODY_W - 40}
                y={y}
                textAnchor={left ? 'start' : 'end'}
                dominantBaseline="middle"
              >
                {levelText(levels?.get(pin.name))!.text}
              </text>
            )}
            <text
              className="pinout-name"
              x={at(COLUMN.name - 4)}
              y={y}
              textAnchor={anchor}
              dominantBaseline="middle"
            >
              {pin.name}
            </text>
            {arduino.get(pin.number) && (
              <text
                className="pinout-arduino"
                x={at(COLUMN.arduino)}
                y={y}
                textAnchor={anchor}
                dominantBaseline="middle"
              >
                {arduino.get(pin.number)}
              </text>
            )}
            <text
              className="pinout-functions"
              x={at(COLUMN.functions)}
              y={y}
              textAnchor={anchor}
              dominantBaseline="middle"
            >
              {pin.functions.join(', ')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

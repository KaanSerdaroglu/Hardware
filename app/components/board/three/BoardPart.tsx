import { memo, useContext } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import type { BoardPartGeometry } from '../../../schemas';
import type { BoardModel, HeaderPin } from '../../../lib/board';
import { DEG, toScene } from './coords';
import { PartBody } from './packages';
import { heightOf } from './package-heights';
import { LiveLedGlow, LivePinMark } from './live';
import { LiveContext } from './live-context';
import { PART } from './palette';
import { SELECT_GOLD, VisualContext, type VisualState } from './visual-state';

type Props = {
  board: BoardModel;
  part: BoardPartGeometry;
  state: VisualState;
  onHover: (refdes: string | null, e?: ThreeEvent<PointerEvent>) => void;
  onSelect: (refdes: string) => void;
  /** Individually selectable pins, for headers. */
  pins?: HeaderPin[];
  selectedPin?: string | null;
  hoveredPin?: string | null;
  onPinHover?: (pinId: string | null, e?: ThreeEvent<PointerEvent>) => void;
  onPinSelect?: (pinId: string) => void;
  /** Pads of this part to mark in gold (the other end of a selected pin's connection). */
  markedPads?: string[];
};

const isMaleHeader = (pkg: string) => pkg.startsWith('2X');

/** The Uno's on-board LEDs the simulation lights: refdes and LED name are the same. */
const UNO_LEDS: Record<string, string> = { L: 'L', TX: 'TX', RX: 'RX', ON: 'ON' };
/** Pin parts whose pins are the only thing to point at (the Pico's pins cover the whole board). */
const PINS_ONLY = new Set(['PICO-PINS']);

/** Gold marks drawn over everything, so they stay visible behind taller parts. */
function GoldPlate({
  x,
  y,
  z,
  w,
  d,
  opacity,
  round = false,
}: {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  opacity: number;
  round?: boolean;
}) {
  return (
    <mesh
      position={[x, z, -y]}
      rotation={[-Math.PI / 2, 0, 0]}
      raycast={() => null}
      renderOrder={10}
    >
      {round ? <circleGeometry args={[w / 2, 24]} /> : <planeGeometry args={[w, d]} />}
      <meshBasicMaterial
        color={SELECT_GOLD}
        transparent
        opacity={opacity}
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
}

/**
 * One physical part: its body, a gold footprint when selected, and an invisible hit box
 * so even the smallest parts are easy to point at. Headers also get one hit box per pin.
 */
export const BoardPart = memo(function BoardPart({
  board,
  part,
  state,
  onHover,
  onSelect,
  pins,
  selectedPin,
  hoveredPin,
  onPinHover,
  onPinSelect,
  markedPads,
}: Props) {
  const [x, z] = toScene(board, part.x, part.y);
  const bottom = part.side === 'bottom';
  const [minX, minY, maxX, maxY] = part.bounds;
  const w = maxX - minX;
  const d = maxY - minY;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const h = Math.max(heightOf(part.package), 0.6);
  const padByName = new Map(part.pads.map((p) => [p.name, p]));
  const male = isMaleHeader(part.package);
  const live = useContext(LiveContext);
  const ledName = (board.parts.leds ?? UNO_LEDS)[part.refdes];

  return (
    <VisualContext.Provider value={state}>
      <group
        name={part.refdes}
        position={[x, bottom ? -board.geometry.thickness : 0, z]}
        rotation={bottom ? [Math.PI, -part.rot * DEG, 0] : [0, part.rot * DEG, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(part.refdes, e);
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          onHover(part.refdes, e);
        }}
        onPointerOut={() => onHover(null)}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(part.refdes);
        }}
      >
        <PartBody part={part} />
        {live && ledName && (
          <LiveLedGlow
            led={ledName}
            color={/GREEN/i.test(part.value) ? PART.ledGreen : PART.ledYellow}
            x={cx}
            y={cy}
            z={h + 0.02}
            w={Math.min(w, d) * 0.85}
            d={Math.max(w, d) * 0.75}
          />
        )}
        {state === 'selected' && (
          <GoldPlate x={cx} y={cy} z={0.05} w={w + 1.2} d={d + 1.2} opacity={0.5} />
        )}
        {!PINS_ONLY.has(part.package) && (
          <mesh position={[cx, h / 2, -cy]} userData={{ hitbox: true }}>
            <boxGeometry args={[Math.max(w, 1.6), h, Math.max(d, 1.6)]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          </mesh>
        )}

        {pins?.map((pin) => {
          const pad = padByName.get(pin.pad);
          if (!pad) return null;
          const top = male ? 8.3 : h;
          const lit = pin.id === selectedPin ? 0.95 : pin.id === hoveredPin ? 0.6 : 0;
          return (
            <group key={pin.id}>
              <mesh
                position={[pad.x, male ? 5.5 : h - 0.5, -pad.y]}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  onPinHover?.(pin.id, e);
                }}
                onPointerMove={(e) => {
                  e.stopPropagation();
                  onPinHover?.(pin.id, e);
                }}
                onPointerOut={(e) => {
                  e.stopPropagation();
                  onPinHover?.(null);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onPinSelect?.(pin.id);
                }}
              >
                <boxGeometry args={[2.3, male ? 6.4 : 1.4, 2.3]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
              </mesh>
              {lit > 0 && (
                <GoldPlate x={pad.x} y={pad.y} z={top + 0.04} w={2.0} d={2.0} opacity={lit} />
              )}
              {live && <LivePinMark id={pin.id} x={pad.x} y={pad.y} z={top + 0.08} />}
            </group>
          );
        })}

        {markedPads?.map((name) => {
          const pad = padByName.get(name);
          if (!pad) return null;
          // On the socketed DIP chip, light up the actual leg; elsewhere mark the pad itself.
          if (part.package === 'DIL28-3')
            return (
              <mesh
                key={name}
                position={[pad.x, 5.3, -Math.sign(pad.y) * 3.45]}
                raycast={() => null}
              >
                <boxGeometry args={[0.8, 2.6, 0.5]} />
                <meshBasicMaterial color={SELECT_GOLD} />
              </mesh>
            );
          return (
            <GoldPlate
              key={name}
              x={pad.x}
              y={pad.y}
              z={0.08}
              w={1.6}
              d={1.6}
              opacity={0.95}
              round
            />
          );
        })}
      </group>
    </VisualContext.Provider>
  );
});

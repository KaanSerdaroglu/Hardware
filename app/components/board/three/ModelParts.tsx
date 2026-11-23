import { useContext } from 'react';
import { ModelContext } from './model-context';
import type { BoardPartGeometry } from '../../../schemas';
import { Highlight, Mat } from './PartVisual';
import { PART, PCB } from './palette';

/** Physical colours of the Pico's parts (the model itself carries none). */
const COLOR: Record<string, { color: string; metalness?: number; roughness?: number }> = {
  U1: { color: PART.black },
  U2: { color: PART.black },
  U3: { color: PART.black },
  Q1: { color: PART.black },
  D1: { color: PART.black },
  L1: { color: '#2b2d30' },
  C1: { color: PART.ceramic },
  C2: { color: PART.ceramic },
  X1: { color: PART.metal, metalness: 0.7, roughness: 0.35 },
  D2: { color: PART.led },
  SW1: { color: PART.metal, metalness: 0.6, roughness: 0.4 },
  J1: { color: PART.metal, metalness: 0.75, roughness: 0.3 },
};

/** A part drawn from the model, in the part's own frame. */
export function ModelPartBody({ part }: { part: BoardPartGeometry }) {
  const meshes = useContext(ModelContext);
  const geometry = meshes?.get(part.refdes);
  if (!geometry) return null;
  const c = COLOR[part.refdes] ?? { color: PART.black };
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <Mat color={c.color} metalness={c.metalness} roughness={c.roughness ?? 0.55} />
      <Highlight />
    </mesh>
  );
}

/** The board itself from the model: its outline, holes and castellations, in solder mask. */
export function ModelBoard({ soldermask }: { soldermask: string }) {
  const meshes = useContext(ModelContext);
  const geometry = meshes?.get('BOARD');
  if (!geometry) return null;
  return (
    <mesh name="pcb" geometry={geometry} receiveShadow raycast={() => null}>
      <meshStandardMaterial color={soldermask} roughness={0.7} />
    </mesh>
  );
}

/** The gold pads around the castellated pin holes, drawn on the board's top. */
export function CastellatedPads({ part }: { part: BoardPartGeometry }) {
  return (
    <>
      {part.pads.map((pad) =>
        pad.kind === 'th' ? (
          <mesh
            key={pad.name}
            position={[pad.x, 0.01, -pad.y]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={() => null}
          >
            <ringGeometry args={[pad.drill / 2, pad.diameter / 2, 24]} />
            <meshStandardMaterial color={PCB.gold} metalness={0.8} roughness={0.35} />
          </mesh>
        ) : null,
      )}
    </>
  );
}

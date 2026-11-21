import { useContext, type ReactNode } from 'react';
import { Outlines } from '@react-three/drei';
import { HOVER_GOLD, SELECT_GOLD, VisualContext } from './visual-state';

type MatProps = {
  color: string;
  metalness?: number;
  roughness?: number;
  opacity?: number;
  emissive?: string;
  emissiveIntensity?: number;
};

/** A standard material that fades when another part is in focus. */
export function Mat({
  color,
  metalness = 0,
  roughness = 0.6,
  opacity = 1,
  emissive,
  emissiveIntensity,
}: MatProps) {
  const state = useContext(VisualContext);
  const dim = state === 'dim';
  const finalOpacity = dim ? opacity * 0.3 : opacity;
  return (
    <meshStandardMaterial
      color={color}
      metalness={metalness}
      roughness={roughness}
      transparent={finalOpacity < 1}
      opacity={finalOpacity}
      depthWrite={!dim}
      emissive={emissive}
      emissiveIntensity={emissiveIntensity}
    />
  );
}

/** Gold outline on hovered and selected parts. */
export function Highlight() {
  const state = useContext(VisualContext);
  if (state === 'selected') return <Outlines color={SELECT_GOLD} thickness={0.22} />;
  if (state === 'hover') return <Outlines color={HOVER_GOLD} thickness={0.14} />;
  return null;
}

type BoxProps = {
  /** Centre in the part's local frame (mm). */
  x?: number;
  y?: number;
  /** Bottom of the box above the board surface. */
  z?: number;
  w: number;
  d: number;
  h: number;
  children: ReactNode;
  outline?: boolean;
};

/** A box in part-local coordinates: w along local x, d along local y, h upwards. */
export function Box({ x = 0, y = 0, z = 0, w, d, h, children, outline = true }: BoxProps) {
  return (
    <mesh position={[x, z + h / 2, -y]} castShadow receiveShadow>
      <boxGeometry args={[w, h, d]} />
      {children}
      {outline && <Highlight />}
    </mesh>
  );
}

type CylProps = {
  x?: number;
  y?: number;
  z?: number;
  r: number;
  h: number;
  /** Lay the cylinder along local x instead of standing it up. */
  horizontal?: boolean;
  children: ReactNode;
  outline?: boolean;
};

export function Cyl({
  x = 0,
  y = 0,
  z = 0,
  r,
  h,
  horizontal = false,
  children,
  outline = true,
}: CylProps) {
  return (
    <mesh
      position={horizontal ? [x, z + r, -y] : [x, z + h / 2, -y]}
      rotation={horizontal ? [0, 0, Math.PI / 2] : [0, 0, 0]}
      castShadow
      receiveShadow
    >
      <cylinderGeometry args={[r, r, h, 28]} />
      {children}
      {outline && <Highlight />}
    </mesh>
  );
}

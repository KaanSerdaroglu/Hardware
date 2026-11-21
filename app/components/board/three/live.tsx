import { useContext, useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, type Mesh, type MeshBasicMaterial } from 'three';
import { SELECT_GOLD } from './visual-state';

import { LiveContext, type LiveLeds, type LiveSource } from './live-context';

/** Redraws the scene whenever the simulator sends a frame. */
export function LiveDriver({ live }: { live: LiveSource }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => live.subscribe(() => invalidate()), [live, invalidate]);
  return null;
}

const LOW_GREY = '#2a3330';

/**
 * A mark on top of a header pin: gold while the pin drives high, dark grey while it drives low,
 * gold at partial strength with a ring for PWM. Inputs show nothing.
 */
export function LivePinMark({ id, x, y, z }: { id: string; x: number; y: number; z: number }) {
  const live = useContext(LiveContext);
  const plate = useRef<Mesh>(null);
  const ring = useRef<Mesh>(null);
  useFrame(() => {
    const p = live?.pin(id);
    const m = plate.current;
    const r = ring.current;
    if (!m || !r) return;
    const mat = m.material as MeshBasicMaterial;
    const output = p?.mode === 'output';
    m.visible = output;
    r.visible = !!(output && p?.pwm);
    if (!output || !p) return;
    if (p.pwm) {
      mat.color.set(SELECT_GOLD);
      mat.opacity = 0.2 + 0.7 * p.duty;
    } else {
      mat.color.set(p.high ? SELECT_GOLD : LOW_GREY);
      mat.opacity = p.high ? 0.9 : 0.75;
    }
  });
  return (
    <group position={[x, z, -y]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh ref={plate} raycast={() => null} renderOrder={11} visible={false}>
        <planeGeometry args={[1.7, 1.7]} />
        <meshBasicMaterial transparent depthWrite={false} depthTest={false} />
      </mesh>
      <mesh ref={ring} raycast={() => null} renderOrder={12} visible={false}>
        <ringGeometry args={[1.25, 1.45, 24]} />
        <meshBasicMaterial
          color={SELECT_GOLD}
          transparent
          opacity={0.9}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>
    </group>
  );
}

/** The glow of an on-board LED: a lit lens and a soft halo, as bright as the simulation says. */
export function LiveLedGlow({
  led,
  color,
  x,
  y,
  z,
  w,
  d,
}: {
  led: keyof LiveLeds;
  color: string;
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
}) {
  const live = useContext(LiveContext);
  const lens = useRef<Mesh>(null);
  const halo = useRef<Mesh>(null);
  useFrame(() => {
    const b = live?.leds()?.[led] ?? 0;
    if (lens.current) (lens.current.material as MeshBasicMaterial).opacity = b;
    if (halo.current) (halo.current.material as MeshBasicMaterial).opacity = b * 0.45;
    if (lens.current) lens.current.visible = b > 0.01;
    if (halo.current) halo.current.visible = b > 0.01;
  });
  return (
    <group position={[x, z, -y]}>
      <mesh ref={lens} raycast={() => null} visible={false}>
        <boxGeometry args={[w, 0.12, d]} />
        <meshBasicMaterial color={color} transparent />
      </mesh>
      <mesh ref={halo} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} visible={false}>
        <circleGeometry args={[Math.max(w, d) * 1.1, 32]} />
        <meshBasicMaterial
          color={color}
          transparent
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

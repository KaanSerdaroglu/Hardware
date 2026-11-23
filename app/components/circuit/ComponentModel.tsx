import { useLayoutEffect, useMemo, useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { Edges, Line } from '@react-three/drei';
import * as THREE from 'three';
import type { CircuitComponent, TerminalRef } from '../../schemas/circuit';
import { unoBoard } from '../../lib/board';
import { BODY_SIZE, localTerminal, UNO_LIFT, type Point3 } from '../../lib/circuit/geometry';
import { terminalKey, terminalsOf } from '../../lib/circuit/catalog';
import { PcbBase } from '../board/three/PcbBase';
import { PartBody } from '../board/three/packages';
import { toScene } from '../board/three/coords';

export function WireTube({
  points,
  color,
  name,
  onClick,
  radius = 0.35,
}: {
  points: Point3[];
  color: string;
  name?: string;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  radius?: number;
}) {
  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        points.map((p) => new THREE.Vector3(...p)),
        false,
        'centripetal',
      ),
    [points],
  );
  return (
    <mesh name={name} onClick={onClick}>
      <tubeGeometry args={[curve, Math.max(16, points.length * 8), radius, 8, false]} />
      <meshStandardMaterial color={color} roughness={0.5} />
    </mesh>
  );
}
function Box({ at, size, color }: { at: Point3; size: Point3; color: string }) {
  return (
    <mesh position={at}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  );
}
function Cylinder({
  at,
  radius,
  height,
  color,
  axial = false,
}: {
  at: Point3;
  radius: number;
  height: number;
  color: string;
  axial?: boolean;
}) {
  return (
    <mesh position={at} rotation={axial ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
      <cylinderGeometry args={[radius, radius, height, 20]} />
      <meshStandardMaterial color={color} roughness={0.5} />
    </mesh>
  );
}
function UnoModel() {
  return (
    <group position={[0, UNO_LIFT, 0]}>
      <PcbBase board={unoBoard} />
      {unoBoard.geometry.parts.map((part) => {
        const [x, z] = toScene(unoBoard, part.x, part.y),
          bottom = part.side === 'bottom';
        return (
          <group
            key={part.refdes}
            position={[x, bottom ? -unoBoard.geometry.thickness : 0, z]}
            rotation={
              bottom
                ? [Math.PI, (-part.rot * Math.PI) / 180, 0]
                : [0, (part.rot * Math.PI) / 180, 0]
            }
          >
            <PartBody part={part} />
          </group>
        );
      })}
    </group>
  );
}
function Body({ c, brightness }: { c: CircuitComponent; brightness: number }) {
  switch (c.kind) {
    case 'uno':
      return <UnoModel />;
    case 'breadboard':
      return (
        <>
          <Box at={[0, 4, 0]} size={[50, 8, 84]} color="#e5e6dc" />
          <Box at={[0, 8.02, 0]} size={[4.5, 0.1, 78]} color="#a0a498" />
          {[-19.05, 19.05].map((x) => (
            <Line
              key={x}
              points={[
                [x - 1.1, 8.1, -33],
                [x - 1.1, 8.1, 33],
              ]}
              color="#a63f35"
              lineWidth={1}
            />
          ))}
          {[-21.59, 21.59].map((x) => (
            <Line
              key={x}
              points={[
                [x - 1, 8.1, -33],
                [x - 1, 8.1, 33],
              ]}
              color="#396b9c"
              lineWidth={1}
            />
          ))}
        </>
      );
    case 'resistor':
      return <Cylinder at={[0, 3.5, 0]} radius={1.25} height={6.5} color="#72a5b3" axial />;
    case 'diode':
      return (
        <>
          <Cylinder at={[0, 3, 0]} radius={0.85} height={3.4} color="#bc8254" axial />
          <Cylinder at={[0, 3, 1.15]} radius={0.88} height={0.45} color="#252a28" axial />
        </>
      );
    case 'led': {
      const color = { red: '#be342b', green: '#368151', blue: '#396cb6' }[c.parameters.color];
      return (
        <>
          <Cylinder at={[0, 3.2, 0]} radius={2.75} height={0.8} color={color} />
          <Cylinder at={[0, 6.2, 0]} radius={2.5} height={6} color={color} />
          <mesh position={[0, 9.2, 0]}>
            <sphereGeometry args={[2.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial
              color={color}
              roughness={0.25}
              emissive={color}
              emissiveIntensity={brightness * 3}
            />
          </mesh>
        </>
      );
    }
    case 'npn':
      return (
        <>
          <Cylinder at={[0, 5.6, 0]} radius={2.4} height={4.76} color="#282b29" />
          <Box at={[-1.9, 5.6, 0]} size={[0.6, 4.76, 3.4]} color="#363a36" />
        </>
      );
    case 'pushbutton':
      return (
        <>
          <Box at={[0, 2.3, 0]} size={[6, 3, 6]} color="#313532" />
          <Box at={[0, 3.85, 0]} size={[6, 0.2, 6]} color="#b6b9b4" />
          <Cylinder at={[0, 4.4, 0]} radius={1.75} height={1} color="#e1d8bd" />
        </>
      );
    case 'potentiometer':
      return (
        <>
          <Box at={[0, 6.2, 0]} size={[9.53, 9.53, 9.53]} color="#316789" />
          <Cylinder at={[0, 11.1, 0]} radius={3} height={0.8} color="#c9b67c" />
          <Box at={[0, 11.55, 0]} size={[4.5, 0.1, 0.6]} color="#4a493b" />
        </>
      );
    case 'uart':
      return (
        <>
          <Box at={[0, 4, 0]} size={[26, 8, 20]} color="#34463f" />
          <Box at={[0, 8.1, -1]} size={[20, 0.3, 11]} color="#a5ba9e" />
          <Line
            points={[
              [-8, 8.4, -1],
              [-5, 8.4, -1],
              [-5, 8.4, -4],
              [-1, 8.4, -4],
              [-1, 8.4, 2],
              [3, 8.4, 2],
              [3, 8.4, -4],
              [8, 8.4, -4],
            ]}
            color="#35523d"
            lineWidth={2}
          />
        </>
      );
    case 'junction':
      return <Cylinder at={[0, 1.5, 0]} radius={2} height={3} color="#b99036" />;
  }
}
export function ComponentModel({
  component: c,
  selected,
  brightness = 0,
}: {
  component: CircuitComponent;
  selected: boolean;
  brightness?: number;
}) {
  const leads = !['uno', 'breadboard', 'uart', 'junction'].includes(c.kind);
  const [w, h, d] = BODY_SIZE[c.kind];
  return (
    <>
      <Body c={c} brightness={brightness} />
      {leads &&
        terminalsOf(c).map((t) => {
          const p = localTerminal(c, t.id);
          const axial = c.kind === 'resistor' || c.kind === 'diode';
          const top: Point3 = axial
            ? [
                0,
                c.kind === 'resistor' ? 3.5 : 3,
                Math.sign(p[2]) * (c.kind === 'resistor' ? 3.25 : 1.7),
              ]
            : [p[0] * 0.6, c.kind === 'potentiometer' ? 2 : 3.5, p[2] * 0.6];
          return (
            <WireTube
              key={t.id}
              points={[p, [p[0], top[1] - 0.6, p[2]], top]}
              radius={0.25}
              color="#b8b9b3"
            />
          );
        })}
      {selected && (
        <mesh position={[0, h / 2, 0]} raycast={() => null}>
          <boxGeometry args={[w + 2, h + 1, d + 2]} />
          <meshBasicMaterial visible={false} />
          <Edges color="#c08a12" />
        </mesh>
      )}
    </>
  );
}

/** One instanced mesh per component, including all 400 breadboard contacts. */
export function TerminalCloud({
  component: c,
  arrange,
  occupied,
  highlighted,
  onPick,
  onHover,
}: {
  component: CircuitComponent;
  arrange: boolean;
  occupied: Set<string>;
  highlighted: Set<string>;
  onPick: (ref: TerminalRef) => void;
  onHover: (ref: TerminalRef | null) => void;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null),
    terminals = terminalsOf(c);
  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4(),
      color = new THREE.Color();
    terminals.forEach((t, i) => {
      const point = localTerminal(c, t.id),
        key = terminalKey({ component: c.id, terminal: t.id });
      matrix.makeTranslation(...point);
      mesh.current!.setMatrixAt(i, matrix);
      color.set(highlighted.has(key) ? '#f2b928' : occupied.has(key) ? '#4e9e88' : '#303a35');
      mesh.current!.setColorAt(i, color);
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
    if (mesh.current!.instanceColor) mesh.current!.instanceColor.needsUpdate = true;
    mesh.current!.computeBoundingSphere();
  }, [c, terminals, occupied, highlighted]);
  const terminalAt = (e: ThreeEvent<PointerEvent | MouseEvent>) => ({
    component: c.id,
    terminal: terminals[e.instanceId ?? 0]!.id,
  });
  return (
    <instancedMesh
      name={`terminals:${c.id}`}
      ref={mesh}
      args={[undefined, undefined, terminals.length]}
      onPointerDown={(e) => {
        if (!arrange) e.stopPropagation();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(terminalAt(e));
      }}
      onPointerOut={() => onHover(null)}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta < 5) onPick(terminalAt(e));
      }}
    >
      <sphereGeometry args={[c.kind === 'breadboard' ? 0.65 : 0.85, 10, 8]} />
      <meshStandardMaterial roughness={0.7} />
    </instancedMesh>
  );
}

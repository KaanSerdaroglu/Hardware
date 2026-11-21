import { useMemo } from 'react';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import silkFontUrl from '@fontsource/atkinson-hyperlegible-mono/files/atkinson-hyperlegible-mono-latin-600-normal.woff?url';
import type { BoardModel } from '../../../lib/board';
import { DEG, localToBoard, toScene } from './coords';
import { PCB } from './palette';

type Seg = [number, number, number, number, number];

/** Flat quads for a list of line segments, merged into one geometry at height y. */
function segmentsGeometry(board: BoardModel, segs: Seg[], y: number, faceDown = false) {
  const pos: number[] = [];
  for (const [x1, y1, x2, y2, w] of segs) {
    const [ax, az] = toScene(board, x1, y1);
    const [bx, bz] = toScene(board, x2, y2);
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const nx = (-(bz - az) / len) * (w / 2);
    const nz = ((bx - ax) / len) * (w / 2);
    // Extend each end by half the width so joints look continuous.
    const ex = ((bx - ax) / len) * (w / 2);
    const ez = ((bz - az) / len) * (w / 2);
    const p1 = [ax - ex + nx, y, az - ez + nz];
    const p2 = [ax - ex - nx, y, az - ez - nz];
    const p3 = [bx + ex - nx, y, bz + ez - nz];
    const p4 = [bx + ex + nx, y, bz + ez + nz];
    const quad = faceDown ? [p1, p2, p3, p1, p3, p4] : [p1, p3, p2, p1, p4, p3];
    for (const p of quad) pos.push(...(p as number[]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Filled polygons (triangle fans) merged into one geometry. */
function polygonsGeometry(board: BoardModel, polys: [number, number][][], y: number) {
  const pos: number[] = [];
  for (const poly of polys) {
    const pts = poly.map(([x, py]) => toScene(board, x, py));
    let cx = 0;
    let cz = 0;
    for (const [x, z] of pts) {
      cx += x / pts.length;
      cz += z / pts.length;
    }
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      pos.push(cx, y, cz, b[0], y, b[1], a[0], y, a[1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function circle(cx: number, cy: number, r: number, n = 16): [number, number][] {
  return Array.from({ length: n }, (_, i) => [
    cx + r * Math.cos((i / n) * 2 * Math.PI),
    cy + r * Math.sin((i / n) * 2 * Math.PI),
  ]);
}

function rect(cx: number, cy: number, w: number, h: number, rotDeg: number): [number, number][] {
  const a = rotDeg * DEG;
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([x, y]) => [
    cx + x! * Math.cos(a) - y! * Math.sin(a),
    cy + x! * Math.sin(a) + y! * Math.cos(a),
  ]);
}

/** Copper pads and their drill holes, in board coordinates. */
function padShapes(board: BoardModel) {
  const pads: [number, number][][] = [];
  const drills: [number, number][][] = [];
  for (const part of board.geometry.parts) {
    if (part.side !== 'top') continue;
    for (const pad of part.pads) {
      const toBoard = (poly: [number, number][]) => poly.map(([x, y]) => localToBoard(part, x, y));
      if (pad.kind === 'smd') {
        pads.push(toBoard(rect(pad.x, pad.y, pad.w, pad.h, pad.rot)));
      } else {
        const d = pad.diameter;
        if (pad.shape === 'square') pads.push(toBoard(rect(pad.x, pad.y, d, d, pad.rot)));
        else if (pad.shape === 'long') pads.push(toBoard(rect(pad.x, pad.y, d * 1.6, d, pad.rot)));
        else pads.push(toBoard(circle(pad.x, pad.y, d / 2, pad.shape === 'octagon' ? 8 : 16)));
        drills.push(toBoard(circle(pad.x, pad.y, pad.drill / 2, 12)));
      }
    }
  }
  return { pads, drills };
}

export function PcbBase({ board }: { board: BoardModel }) {
  const { geometry } = board;
  const t = geometry.thickness;

  const substrate = useMemo(() => {
    const shape = new THREE.Shape(
      geometry.outline.map(([x, y]) => new THREE.Vector2(...toScene(board, x, y))),
    );
    for (const h of geometry.holes) {
      const [hx, hz] = toScene(board, h.x, h.y);
      const path = new THREE.Path();
      path.absarc(hx, hz, h.drill / 2, 0, Math.PI * 2, true);
      shape.holes.push(path);
    }
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: t,
      bevelEnabled: false,
      curveSegments: 24,
    });
    // Shape lies in x/z (scene coords); extrusion runs along +z. Turn it so the board lies flat.
    g.rotateX(Math.PI / 2);
    return g;
  }, [board, geometry, t]);

  const layers = useMemo(() => {
    const { pads, drills } = padShapes(board);
    return {
      tracesTop: segmentsGeometry(board, geometry.traces.top as Seg[], 0.012),
      tracesBottom: segmentsGeometry(board, geometry.traces.bottom as Seg[], -t - 0.012, true),
      silk: segmentsGeometry(board, geometry.silkLines as Seg[], 0.03),
      pads: polygonsGeometry(board, pads, 0.02),
      drills: polygonsGeometry(board, drills, 0.035),
      vias: polygonsGeometry(
        board,
        geometry.vias.map(([x, y, d]) => circle(x, y, d / 2 + 0.25, 10)),
        0.016,
      ),
    };
  }, [board, geometry, t]);

  return (
    <group name="pcb" raycast={() => null}>
      <mesh geometry={substrate} receiveShadow raycast={() => null}>
        <meshPhysicalMaterial
          attach="material-0"
          color={PCB.soldermask}
          roughness={0.42}
          clearcoat={0.6}
          clearcoatRoughness={0.35}
        />
        <meshStandardMaterial attach="material-1" color={PCB.edge} roughness={0.85} />
      </mesh>
      <mesh geometry={layers.tracesTop} receiveShadow raycast={() => null}>
        <meshStandardMaterial color={PCB.trace} roughness={0.5} />
      </mesh>
      <mesh geometry={layers.tracesBottom} raycast={() => null}>
        <meshStandardMaterial color={PCB.trace} roughness={0.5} />
      </mesh>
      <mesh geometry={layers.vias} raycast={() => null}>
        <meshStandardMaterial color={PCB.via} roughness={0.5} />
      </mesh>
      <mesh geometry={layers.pads} receiveShadow raycast={() => null}>
        <meshStandardMaterial color={PCB.gold} metalness={1} roughness={0.32} />
      </mesh>
      <mesh geometry={layers.drills} raycast={() => null}>
        <meshBasicMaterial color={PCB.drill} />
      </mesh>
      <mesh geometry={layers.silk} raycast={() => null}>
        <meshStandardMaterial color={PCB.silk} roughness={0.9} />
      </mesh>
      {geometry.silkText.map((label, i) => {
        const [x, z] = toScene(board, label.x, label.y);
        return (
          <Text
            key={i}
            font={silkFontUrl}
            position={[x, 0.04, z]}
            rotation={[-Math.PI / 2, 0, label.rot * DEG]}
            fontSize={label.size / 0.72}
            anchorX="left"
            anchorY="bottom-baseline"
            color={PCB.silk}
            raycast={() => null}
          >
            {label.text}
          </Text>
        );
      })}
    </group>
  );
}

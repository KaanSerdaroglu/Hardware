import {
  forwardRef,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { CameraControls, Environment, Grid, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import type { BoardModel } from '../../../lib/board';
import { BoardPart } from './BoardPart';
import { LiveDriver } from './live';
import { LiveContext, type LiveSource } from './live-context';
import { ModelBoard } from './ModelParts';
import { ModelContext, useModelMeshes } from './model-context';
import { PcbBase } from './PcbBase';
import { heightOf } from './package-heights';
import { DEG, toScene } from './coords';
import type { VisualState } from './visual-state';
import { usePrefersReducedMotion, useThemeColors } from './useThemeColors';

export type BoardSceneHandle = {
  resetView: () => void;
  topView: () => void;
  bottomView: () => void;
};

type Pointer = { x: number; y: number };

type Props = {
  board: BoardModel;
  selectedRefdes: string[];
  hoveredRefdes: string[];
  onHover: (refdes: string | null, pointer?: Pointer) => void;
  onSelect: (refdes: string) => void;
  /** Selected and hovered header pin ids ("IOH.6"). */
  selectedPin: string | null;
  hoveredPin: string | null;
  /** Pads ("ZU4.19") wired to the selected pin, marked in gold. */
  markedPads: string[];
  onPinHover: (pinId: string | null, pointer?: Pointer) => void;
  onPinSelect: (pinId: string) => void;
  /** The running simulation, when there is one: lights LEDs and marks pin levels. */
  live?: LiveSource | null;
};

/** Camera directions (not distances): the board is then fitted to the viewport. */
const ANGLED = [0, 72, 66] as const;
const TOP = [0, 100, 0.001] as const;
const BOTTOM = [0, -100, 0.001] as const;

function boardBox(board: BoardModel) {
  const [w, d] = board.size;
  // A board drawn from its maker's model (the Pico) has only its USB socket just past the top edge.
  if (board.geometry.model)
    return new THREE.Box3(
      new THREE.Vector3(-w / 2, -board.geometry.thickness, -d / 2 - 1.5),
      new THREE.Vector3(w / 2, 4, d / 2),
    );
  // Include the USB connector and power jack, which overhang the left edge.
  return new THREE.Box3(
    new THREE.Vector3(-w / 2 - 7, -board.geometry.thickness, -d / 2),
    new THREE.Vector3(w / 2, 9, d / 2),
  );
}

/** Scene position of a pad ("ZU4.19") at the top of its part. */
function padPoint(board: BoardModel, padId: string): THREE.Vector3 | null {
  const [refdes = '', name = ''] = padId.split('.');
  const p = board.partByRefdes.get(refdes);
  const pad = p?.pads.find((q) => q.name === name);
  if (!p || !pad) return null;
  const a = p.rot * DEG;
  const bx = p.x + pad.x * Math.cos(a) - pad.y * Math.sin(a);
  const by = p.y + pad.x * Math.sin(a) + pad.y * Math.cos(a);
  const [sx, sz] = toScene(board, bx, by);
  return new THREE.Vector3(sx, heightOf(p.package), sz);
}

/** Box around a set of parts and pads in scene coordinates. */
function partsBox(board: BoardModel, refdes: string[], pads: string[] = []): THREE.Box3 | null {
  const box = new THREE.Box3();
  let any = false;
  for (const id of pads) {
    const pt = padPoint(board, id);
    if (!pt) continue;
    box.expandByPoint(pt);
    box.expandByPoint(pt.clone().setY(0));
    any = true;
  }
  for (const r of refdes) {
    const p = board.partByRefdes.get(r);
    if (!p) continue;
    const a = p.rot * DEG;
    const corners: [number, number][] = [
      [p.bounds[0], p.bounds[1]],
      [p.bounds[2], p.bounds[1]],
      [p.bounds[2], p.bounds[3]],
      [p.bounds[0], p.bounds[3]],
    ];
    for (const [lx, ly] of corners) {
      const bx = p.x + lx * Math.cos(a) - ly * Math.sin(a);
      const by = p.y + lx * Math.sin(a) + ly * Math.cos(a);
      const [sx, sz] = toScene(board, bx, by);
      box.expandByPoint(new THREE.Vector3(sx, 0, sz));
      box.expandByPoint(
        new THREE.Vector3(
          sx,
          p.side === 'top' ? heightOf(p.package) : -board.geometry.thickness,
          sz,
        ),
      );
    }
    any = true;
  }
  if (!any) return null;
  // Never zoom in closer than a 34 mm area, so tiny parts keep their surroundings in view.
  const centre = box.getCenter(new THREE.Vector3());
  const min = new THREE.Vector3(34, 4, 34);
  const sz = box.getSize(new THREE.Vector3()).max(min);
  return new THREE.Box3().setFromCenterAndSize(centre, sz);
}

type RigProps = { board: BoardModel; focus: string[]; focusPads: string[]; reducedMotion: boolean };

/**
 * Frames a box from a given viewing direction. (camera-controls' fitToBox snaps the
 * camera to the nearest axis, which would lose the angled view.)
 */
function frameBox(
  controls: CameraControls,
  box: THREE.Box3,
  direction: THREE.Vector3,
  smooth: boolean,
  margin = 1.12,
) {
  const camera = controls.camera as THREE.PerspectiveCamera;
  const dir = direction.clone().normalize();
  const centre = box.getCenter(new THREE.Vector3());
  // Project the box's corners onto the camera's right and up axes to find its size on screen.
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();
  let halfW = 0;
  let halfH = 0;
  let depth = 0;
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z]) {
        const v = new THREE.Vector3(x, y, z).sub(centre);
        halfW = Math.max(halfW, Math.abs(v.dot(right)));
        halfH = Math.max(halfH, Math.abs(v.dot(up)));
        depth = Math.max(depth, Math.abs(v.dot(dir)));
      }
  const vFov = (camera.fov * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  const dist = Math.max(halfH / Math.tan(vFov / 2), halfW / Math.tan(hFov / 2)) * margin + depth;
  const pos = centre.clone().addScaledVector(dir, dist);
  return controls.setLookAt(pos.x, pos.y, pos.z, centre.x, centre.y, centre.z, smooth);
}

const CameraRig = forwardRef<BoardSceneHandle, RigProps>(function CameraRig(
  { board, focus, focusPads, reducedMotion },
  ref,
) {
  const controls = useRef<CameraControls>(null);
  const invalidate = useThree((state) => state.invalidate);
  const animate = !reducedMotion;
  // The view from before the first selection, to go back to when the selection is cleared.
  const before = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const focused = useRef(false);
  /** Where the camera is heading (its end values, if it is still moving). */
  const heading = (c: CameraControls) => ({
    position: c.getPosition(new THREE.Vector3(), true),
    target: c.getTarget(new THREE.Vector3(), true),
  });

  const view = useCallback(
    (dir: readonly [number, number, number], smooth: boolean) => {
      if (controls.current) {
        // Leave room for the view buttons and scale label, including on narrow screens.
        void frameBox(controls.current, boardBox(board), new THREE.Vector3(...dir), smooth, 1.3);
        // A view chosen while a part is selected is the one to go back to afterwards.
        if (focused.current) before.current = heading(controls.current);
        // Instant changes do not emit transitionstart to wake the on-demand renderer.
        invalidate();
      }
    },
    [board, invalidate],
  );

  useImperativeHandle(ref, () => ({
    resetView: () => view(ANGLED, animate),
    topView: () => view(TOP, animate),
    bottomView: () => view(BOTTOM, animate),
  }));

  useEffect(() => {
    view(ANGLED, false);
  }, [view]);

  const focusKey = focus.join(',');
  const padKey = focusPads.join(',');
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    if (!focusKey && !padKey) {
      // Selection cleared: back to the view from before it, or the angled view.
      if (!focused.current) return;
      focused.current = false;
      const saved = before.current;
      before.current = null;
      if (saved) {
        const { position: p, target: t } = saved;
        void c.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, animate);
        invalidate();
      } else view(ANGLED, animate);
      return;
    }
    // The first selection remembers the view; moving between parts keeps that one.
    if (!focused.current) before.current = heading(c);
    focused.current = true;
    const box = partsBox(
      board,
      focusKey ? focusKey.split(',') : [],
      padKey ? padKey.split(',') : [],
    );
    if (!box) return;
    // Keep the current viewing angle, just move in on the part.
    const dir = c.camera.position.clone().sub(c.getTarget(new THREE.Vector3()));
    void frameBox(c, box, dir, animate, 1.25);
    invalidate();
  }, [board, focusKey, padKey, animate, invalidate, view]);

  return (
    <CameraControls
      ref={controls}
      makeDefault
      minDistance={18}
      maxDistance={320}
      maxPolarAngle={Math.PI}
      smoothTime={0.35}
    />
  );
});

/** Provides a model-drawn board's meshes; boards drawn from CAD data need none. */
function WithModel({ board, children }: { board: BoardModel; children: ReactNode }) {
  const model = board.geometry.model;
  if (!model) return <>{children}</>;
  return (
    <Suspense fallback={null}>
      <LoadedModel url={`${import.meta.env.BASE_URL}${model.file}`}>{children}</LoadedModel>
    </Suspense>
  );
}
function LoadedModel({ url, children }: { url: string; children: ReactNode }) {
  const meshes = useModelMeshes(url);
  return <ModelContext.Provider value={meshes}>{children}</ModelContext.Provider>;
}

/** Lets browser tests find where a part is drawn on screen. */
function TestHooks({ board }: { board: BoardModel }) {
  const { camera, gl, scene } = useThree();
  useEffect(() => {
    const api = {
      isBoardReady() {
        return scene.getObjectByName('pcb') !== undefined;
      },
      cameraPosition() {
        return { x: camera.position.x, y: camera.position.y, z: camera.position.z };
      },
      cameraDirection() {
        return camera.getWorldDirection(new THREE.Vector3()).toArray();
      },
      screenPositionOf(refdes: string) {
        const p = board.partByRefdes.get(refdes);
        if (!p) return null;
        const [x, z] = toScene(board, p.x, p.y);
        const v = new THREE.Vector3(x, heightOf(p.package), z).project(camera);
        const rect = gl.domElement.getBoundingClientRect();
        return {
          x: rect.left + ((v.x + 1) / 2) * rect.width,
          y: rect.top + ((1 - v.y) / 2) * rect.height,
        };
      },
      screenPositionOfPin(pinId: string) {
        const pt = padPoint(board, pinId);
        if (!pt) return null;
        const v = pt.project(camera);
        const rect = gl.domElement.getBoundingClientRect();
        return {
          x: rect.left + ((v.x + 1) / 2) * rect.width,
          y: rect.top + ((1 - v.y) / 2) * rect.height,
        };
      },
    };
    (window as unknown as { __hardwareExplorer?: typeof api }).__hardwareExplorer = api;
    return () => {
      delete (window as unknown as { __hardwareExplorer?: typeof api }).__hardwareExplorer;
    };
  }, [board, camera, gl, scene]);
  return null;
}

export const BoardScene = forwardRef<BoardSceneHandle, Props>(function BoardScene(
  {
    board,
    selectedRefdes,
    hoveredRefdes,
    onHover,
    onSelect,
    selectedPin,
    hoveredPin,
    markedPads,
    onPinHover,
    onPinSelect,
    live = null,
  },
  ref,
) {
  const colors = useThemeColors();
  const reducedMotion = usePrefersReducedMotion();
  const selected = useMemo(() => new Set(selectedRefdes), [selectedRefdes]);
  const hovered = useMemo(() => new Set(hoveredRefdes), [hoveredRefdes]);

  const pinOwner = selectedPin?.split('.')[0] ?? null;
  const marksByRefdes = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const id of markedPads) {
      const [r = '', pad = ''] = id.split('.');
      m.set(r, [...(m.get(r) ?? []), pad]);
    }
    return m;
  }, [markedPads]);

  const stateOf = (refdes: string): VisualState => {
    if (selected.has(refdes)) return 'selected';
    if (hovered.has(refdes)) return 'hover';
    // With a pin selected, keep its header and whatever it is wired to in full view.
    if (pinOwner) return refdes === pinOwner || marksByRefdes.has(refdes) ? 'normal' : 'dim';
    if (selected.size > 0) return 'dim';
    return 'normal';
  };

  const handlePinHover = useCallback(
    (pinId: string | null, e?: ThreeEvent<PointerEvent>) => {
      onPinHover(pinId, e ? { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY } : undefined);
    },
    [onPinHover],
  );

  const handleHover = useCallback(
    (refdes: string | null, e?: ThreeEvent<PointerEvent>) => {
      onHover(refdes, e ? { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY } : undefined);
    },
    [onHover],
  );

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      frameloop="demand"
      camera={{ fov: 30, near: 1, far: 3000, position: [0, 140, 124] }}
      gl={{ antialias: true }}
      onPointerMissed={() => onHover(null)}
      style={{ background: colors.mat }}
      aria-hidden="true"
    >
      <LiveContext.Provider value={live}>
        {live && <LiveDriver live={live} />}
        <color attach="background" args={[colors.mat]} />
        <hemisphereLight
          args={['#ffffff', colors.dark ? '#1b2320' : '#9aa39d', colors.dark ? 0.55 : 0.85]}
        />
        <directionalLight
          position={[45, 95, 40]}
          intensity={colors.dark ? 1.6 : 2.1}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-70}
          shadow-camera-right={70}
          shadow-camera-top={70}
          shadow-camera-bottom={-70}
          shadow-camera-near={1}
          shadow-camera-far={300}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-70, 45, -40]} intensity={0.45} />
        <directionalLight position={[0, -80, 35]} intensity={colors.dark ? 1.6 : 2.1} />
        <Environment resolution={128} frames={1}>
          <Lightformer
            intensity={1.6}
            position={[0, 80, 0]}
            rotation-x={Math.PI / 2}
            scale={[160, 160, 1]}
          />
          <Lightformer
            intensity={0.8}
            position={[-120, 30, 0]}
            rotation-y={Math.PI / 2}
            scale={[160, 40, 1]}
          />
          <Lightformer
            intensity={0.8}
            position={[120, 30, 0]}
            rotation-y={-Math.PI / 2}
            scale={[160, 40, 1]}
          />
        </Environment>

        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -board.geometry.thickness - 0.05, 0]}
          receiveShadow
          raycast={() => null}
        >
          <planeGeometry args={[1200, 1200]} />
          <shadowMaterial transparent opacity={colors.dark ? 0.45 : 0.22} />
        </mesh>
        <Grid
          position={[0, -board.geometry.thickness - 0.06, 0]}
          args={[600, 600]}
          cellSize={10}
          cellThickness={0.9}
          cellColor={colors.grid}
          sectionSize={50}
          sectionThickness={1.3}
          sectionColor={colors.grid}
          fadeDistance={460}
          fadeStrength={1.2}
          infiniteGrid
        />

        <WithModel board={board}>
          {board.geometry.model ? (
            <ModelBoard soldermask={board.geometry.model.soldermask} />
          ) : (
            <PcbBase board={board} />
          )}
          {board.geometry.parts.map((part) => (
            <BoardPart
              key={part.refdes}
              board={board}
              part={part}
              state={stateOf(part.refdes)}
              onHover={handleHover}
              onSelect={onSelect}
              pins={board.pinsByRefdes.get(part.refdes)}
              selectedPin={selectedPin?.startsWith(`${part.refdes}.`) ? selectedPin : null}
              hoveredPin={hoveredPin?.startsWith(`${part.refdes}.`) ? hoveredPin : null}
              onPinHover={handlePinHover}
              onPinSelect={onPinSelect}
              markedPads={marksByRefdes.get(part.refdes)}
            />
          ))}
        </WithModel>

        <CameraRig
          ref={ref}
          board={board}
          focus={selectedRefdes}
          focusPads={selectedPin ? [selectedPin, ...markedPads] : []}
          reducedMotion={reducedMotion}
        />
        <TestHooks board={board} />
      </LiveContext.Provider>
    </Canvas>
  );
});

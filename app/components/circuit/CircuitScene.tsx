import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { CameraControls, CameraControlsImpl, Grid, Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import type { CircuitProject, TerminalRef } from '../../schemas/circuit';
import {
  componentCorners,
  terminalPoint,
  wirePoints,
  worldPose,
  BODY_SIZE,
  BREADBOARD_TOP,
  type Point3,
} from '../../lib/circuit/geometry';
import { terminalKey, terminalsOf } from '../../lib/circuit/catalog';
import { ComponentModel, TerminalCloud, WireTube } from './ComponentModel';
import { usePrefersReducedMotion, useThemeColors } from '../board/three/useThemeColors';

export type SceneHandle = {
  fit: () => void;
  focus: () => void;
  top: () => void;
  bottom: () => void;
  zoom: (direction: 'in' | 'out') => void;
};
export type WorkspaceMode = 'Explore' | 'Arrange' | 'Wire';
type Props = {
  brightness?: Record<string, number>;
  project: CircuitProject;
  selected: string;
  mode: WorkspaceMode;
  highlighted: Set<string>;
  selectedWire: string;
  previewWire: [TerminalRef, TerminalRef] | null;
  onSelect: (id: string) => void;
  onTerminal: (ref: TerminalRef) => void;
  onHover: (ref: TerminalRef | null) => void;
  onWire: (id: string) => void;
  onMove: (id: string, pose: { x: number; z: number; rotation: number }) => void;
  onBlockedMove: (id: string) => void;
  onCancel: () => void;
  onFailure: (message: string) => void;
};
function bounds(project: CircuitProject, focus?: string) {
  const box = new THREE.Box3();
  for (const c of project.components.filter(
    (c) => !focus || c.id === focus || c.pose.parent === focus,
  ))
    componentCorners(project, c).forEach((p) => box.expandByPoint(new THREE.Vector3(...p)));
  if (!focus)
    project.wires.forEach((w) =>
      wirePoints(project, w).forEach((p) => box.expandByPoint(new THREE.Vector3(...p))),
    );
  return box.isEmpty()
    ? new THREE.Box3(new THREE.Vector3(-50, 0, -50), new THREE.Vector3(50, 20, 50))
    : box;
}

const Contents = forwardRef<SceneHandle, Props>(function Contents(props, ref) {
  const {
    project,
    selected,
    mode,
    highlighted,
    onSelect,
    onTerminal,
    onHover,
    onWire,
    onMove,
    onBlockedMove,
    onCancel,
    onFailure,
  } = props;
  const controls = useRef<CameraControls>(null),
    { camera, gl, scene, invalidate, size } = useThree();
  const reduced = usePrefersReducedMotion();
  const drag = useRef<{
    id: string;
    pointer: number;
    origin: THREE.Vector3;
    pose: { x: number; z: number; rotation: number };
    moved: boolean;
  } | null>(null);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const fit = (direction: Point3, focus?: string, smooth = !reduced) => {
    const box = bounds(project, focus),
      center = box.getCenter(new THREE.Vector3());
    const dir = new THREE.Vector3(...direction).normalize();
    const right = new THREE.Vector3().crossVectors(camera.up, dir).normalize();
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    const up = new THREE.Vector3().crossVectors(dir, right).normalize();
    let halfW = 8,
      halfH = 8,
      depth = 0;
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) {
          const v = new THREE.Vector3(x, y, z).sub(center);
          halfW = Math.max(halfW, Math.abs(v.dot(right)));
          halfH = Math.max(halfH, Math.abs(v.dot(up)));
          depth = Math.max(depth, Math.abs(v.dot(dir)));
        }
    const perspective = camera as THREE.PerspectiveCamera;
    const vfov = (perspective.fov * Math.PI) / 180,
      hfov = 2 * Math.atan(Math.tan(vfov / 2) * perspective.aspect);
    const distance =
      Math.max(halfW / Math.tan(hfov / 2), halfH / Math.tan(vfov / 2)) * 1.15 + depth;
    const position = center
      .clone()
      .addScaledVector(new THREE.Vector3(...direction).normalize(), distance);
    void controls.current?.setLookAt(...position.toArray(), ...center.toArray(), smooth);
    invalidate();
  };
  const zoom = useCallback(
    (factor: number, pointer?: { x: number; y: number }) => {
      const control = controls.current;
      if (!control || !control.enabled) return;
      const target = control.getTarget(new THREE.Vector3(), true);
      const position = control.getPosition(new THREE.Vector3(), true);
      const distance = position.distanceTo(target);
      const nextDistance = THREE.MathUtils.clamp(
        distance * factor,
        control.minDistance,
        control.maxDistance,
      );
      if (pointer) {
        // Anchor the point under the pointer on the orbit-target plane. Use the pending
        // camera position so consecutive trackpad events accumulate during smoothing.
        const view = camera.clone();
        view.position.copy(position);
        view.lookAt(target);
        view.updateMatrixWorld();
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(pointer.x, pointer.y), view);
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
          view.getWorldDirection(new THREE.Vector3()),
          target,
        );
        const anchor = ray.ray.intersectPlane(plane, new THREE.Vector3());
        if (anchor) {
          target.lerp(anchor, 1 - nextDistance / distance);
          void control.moveTo(...target.toArray(), !reduced);
        }
      }
      void control.dollyTo(nextDistance, !reduced);
      invalidate();
    },
    [camera, invalidate, reduced],
  );
  useEffect(() => {
    const canvas = gl.domElement;
    const wheel = (event: WheelEvent) => {
      if (!controls.current?.enabled) return;
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      // Normalize pixel, line and page deltas without OS-specific multipliers.
      // Trackpad pinch (ctrl+wheel) follows the same bounded dolly as the wheel;
      // it never changes the lens zoom, so Fit and Focus remain predictable.
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      const delta = THREE.MathUtils.clamp(event.deltaY * unit, -120, 120);
      zoom(Math.exp(delta * 0.0005), {
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: 1 - ((event.clientY - rect.top) / rect.height) * 2,
      });
    };
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => canvas.removeEventListener('wheel', wheel);
  }, [gl, zoom]);
  useImperativeHandle(ref, () => ({
    zoom: (direction) => zoom(direction === 'in' ? 1 / 1.15 : 1.15),
    fit: () => fit([0, 1, 0.8]),
    top: () => fit([0, 1, 0.0001]),
    bottom: () => fit([0, -1, 0.0001]),
    focus: () => {
      const direction = camera.position
        .clone()
        .sub(controls.current?.getTarget(new THREE.Vector3()) ?? new THREE.Vector3());
      fit(direction.toArray(), selected);
    },
  }));
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const framed = useRef(false);
  useEffect(() => {
    if (framed.current || !size.width || !size.height) return;
    fitRef.current([0, 1, 0.8], undefined, false);
    framed.current = true;
  }, [size.width, size.height]);
  useEffect(() => {
    const cancel = () => {
      drag.current = null;
      if (controls.current) controls.current.enabled = true;
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel();
    };
    const lost = (e: Event) => {
      e.preventDefault();
      cancel();
      onFailure(
        'The 3D graphics context was lost. Your project is intact; use the forms in Tools or reload to restore the view.',
      );
    };
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', cancel);
    gl.domElement.addEventListener('webglcontextlost', lost);
    return () => {
      cancel();
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', cancel);
      gl.domElement.removeEventListener('webglcontextlost', lost);
    };
  }, [gl, onFailure]);
  // Read-only geometry hooks, matching the existing board explorer's browser-test approach.
  useEffect(() => {
    const projectToScreen = (v: THREE.Vector3) => {
      v.project(camera);
      const rect = gl.domElement.getBoundingClientRect();
      return {
        x: rect.left + ((v.x + 1) / 2) * rect.width,
        y: rect.top + ((1 - v.y) / 2) * rect.height,
      };
    };
    const api = {
      ready: () => !!scene.getObjectByName(`component:${project.components[0]!.id}`),
      cameraPosition: () => camera.position.toArray(),
      cameraTarget: () => controls.current?.getTarget(new THREE.Vector3()).toArray(),
      cameraZoom: () => camera.zoom,
      cameraDirection: () => camera.getWorldDirection(new THREE.Vector3()).toArray(),
      componentPosition: (id: string) => {
        scene.updateMatrixWorld(true);
        return scene
          .getObjectByName(`component:${id}`)
          ?.getWorldPosition(new THREE.Vector3())
          .toArray();
      },
      screenComponent: (id: string) => {
        const c = project.components.find((c) => c.id === id);
        if (!c) return null;
        const pose = worldPose(project, c);
        return projectToScreen(
          new THREE.Vector3(
            pose.x,
            BODY_SIZE[c.kind][1] + (c.pose.parent ? BREADBOARD_TOP : 0),
            pose.z,
          ),
        );
      },
      screenTerminal: (ref: TerminalRef) => {
        scene.updateMatrixWorld(true);
        const mesh = scene.getObjectByName(`terminals:${ref.component}`) as
          THREE.InstancedMesh | undefined;
        const c = project.components.find((c) => c.id === ref.component),
          matrix = new THREE.Matrix4();
        if (!mesh || !c) return null;
        const index = terminalsOf(c).findIndex((t) => t.id === ref.terminal);
        if (index < 0) return null;
        mesh.getMatrixAt(index, matrix);
        return projectToScreen(
          new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld),
        );
      },
      wireEndpoints: (id: string) => {
        const mesh = scene.getObjectByName(`wire:${id}`) as
          THREE.Mesh<THREE.TubeGeometry> | undefined;
        return mesh
          ? [
              mesh.geometry.parameters.path.getPoint(0).toArray(),
              mesh.geometry.parameters.path.getPoint(1).toArray(),
            ]
          : null;
      },
    };
    const win = window as unknown as { __circuitScene?: typeof api };
    win.__circuitScene = api;
    return () => {
      delete win.__circuitScene;
    };
  }, [camera, gl, project, scene]);
  const occupied = new Set(
    [
      ...project.wires.flatMap((w) => [w.from, w.to]),
      ...project.insertions.flatMap((i) => [i.lead, i.hole]),
    ].map(terminalKey),
  );
  const down = (id: string, e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect(id);
    if (mode !== 'Arrange') return;
    const c = project.components.find((c) => c.id === id)!;
    if (c.pose.parent) {
      onBlockedMove(id);
      return;
    }
    const origin = e.ray.intersectPlane(plane, new THREE.Vector3());
    if (!origin) return;
    if (controls.current) controls.current.enabled = false;
    e.nativeEvent.stopImmediatePropagation();
    (e.target as unknown as { setPointerCapture: (id: number) => void }).setPointerCapture(
      e.pointerId,
    );
    drag.current = { id, pointer: e.pointerId, origin, pose: { ...c.pose }, moved: false };
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    e.stopPropagation();
    const point = e.ray.intersectPlane(plane, new THREE.Vector3());
    if (!point) return;
    const delta = point.sub(d.origin);
    if (delta.length() < 0.3 && !d.moved) return;
    d.moved = true;
    onMove(d.id, {
      x: Math.round((d.pose.x + delta.x) * 100) / 100,
      z: Math.round((d.pose.z + delta.z) * 100) / 100,
      rotation: d.pose.rotation,
    });
  };
  const up = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return;
    e.stopPropagation();
    (e.target as unknown as { releasePointerCapture: (id: number) => void }).releasePointerCapture(
      e.pointerId,
    );
    drag.current = null;
    if (controls.current) controls.current.enabled = true;
  };
  return (
    <>
      <hemisphereLight args={['#ffffff', '#8c9b91', 1.5]} />
      <directionalLight position={[60, 120, 60]} intensity={2} />
      <directionalLight position={[0, -100, 30]} intensity={2} />
      <Grid
        position={[0, -0.7, 0]}
        args={[600, 600]}
        cellSize={10}
        sectionSize={50}
        cellColor="#8d998f"
        sectionColor="#768279"
        fadeDistance={400}
        infiniteGrid
        side={THREE.BackSide}
      />
      {project.components.map((c) => {
        const pose = worldPose(project, c);
        return (
          <group
            key={c.id}
            name={`component:${c.id}`}
            position={[pose.x, c.pose.parent ? BREADBOARD_TOP : 0, pose.z]}
            rotation={[0, (-pose.rotation * Math.PI) / 180, 0]}
            onPointerDown={(e) => down(c.id, e)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => {
              drag.current = null;
              if (controls.current) controls.current.enabled = true;
              onCancel();
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta < 5) onSelect(c.id);
            }}
          >
            <ComponentModel
              component={c}
              selected={c.id === selected}
              brightness={props.brightness?.[c.id] ?? 0}
            />
            <TerminalCloud
              component={c}
              arrange={mode === 'Arrange'}
              occupied={occupied}
              highlighted={highlighted}
              onPick={onTerminal}
              onHover={onHover}
            />
            {c.id === selected && (
              <Html
                position={[0, BODY_SIZE[c.kind][1] + 5, 0]}
                center
                style={{ pointerEvents: 'none' }}
              >
                <span className="circuit-model-label">{c.label}</span>
              </Html>
            )}
          </group>
        );
      })}
      {project.wires.map((wire) => (
        <WireTube
          key={wire.id}
          name={`wire:${wire.id}`}
          points={wirePoints(project, wire)}
          color={wire.id === props.selectedWire ? '#f2b928' : wire.color}
          radius={wire.id === props.selectedWire ? 0.55 : 0.35}
          onClick={(e) => {
            e.stopPropagation();
            if (e.delta < 5) onWire(wire.id);
          }}
        />
      ))}
      {project.insertions.map((i) => {
        const a = terminalPoint(project, i.lead),
          b = terminalPoint(project, i.hole);
        return Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.05 ? (
          <Line
            key={i.id}
            points={[a, b]}
            color="#bd8508"
            dashed
            dashSize={1}
            gapSize={0.7}
            lineWidth={2}
          />
        ) : null;
      })}
      {props.previewWire && (
        <Line
          points={wirePoints(project, {
            id: 'preview',
            from: props.previewWire[0],
            to: props.previewWire[1],
            color: '#e0a82e',
            bends: [],
          })}
          color="#c08a12"
          dashed
          dashSize={2}
          gapSize={1}
          lineWidth={3}
        />
      )}
      <CameraControls
        ref={controls}
        makeDefault
        minDistance={12}
        mouseButtons={{
          left: CameraControlsImpl.ACTION.ROTATE,
          middle: CameraControlsImpl.ACTION.DOLLY,
          right: CameraControlsImpl.ACTION.TRUCK,
          wheel: CameraControlsImpl.ACTION.NONE,
        }}
        dollyToCursor
        dollySpeed={0.25}
        draggingSmoothTime={reduced ? 0 : 0.12}
        maxDistance={100000}
        minPolarAngle={0}
        maxPolarAngle={Math.PI}
        smoothTime={reduced ? 0 : 0.2}
      />
    </>
  );
});

export const CircuitScene = forwardRef<SceneHandle, Props>(function CircuitScene(props, ref) {
  const colors = useThemeColors();
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 1.5]}
      camera={{ fov: 35, near: 0.1, far: 200000, position: [60, 200, 180] }}
      gl={{ antialias: true }}
      style={{ background: colors.mat, touchAction: 'none' }}
      aria-hidden="true"
      fallback={
        <p>
          3D graphics are unavailable. Use the equivalent component and connection forms in Tools.
        </p>
      }
    >
      <Contents ref={ref} {...props} />
    </Canvas>
  );
});

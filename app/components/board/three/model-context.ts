import { createContext, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** The meshes of a board drawn from its maker's 3D model, by node name (refdes, or "BOARD"). */
export const ModelContext = createContext<Map<string, THREE.BufferGeometry> | null>(null);

/** Loads a board's glTF model (see tools/build-pico-board.ts) into meshes by node name. */
export function useModelMeshes(url: string): Map<string, THREE.BufferGeometry> {
  const gltf = useLoader(GLTFLoader, url);
  return useMemo(() => {
    const out = new Map<string, THREE.BufferGeometry>();
    gltf.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) out.set(o.name, (o as THREE.Mesh).geometry);
    });
    return out;
  }, [gltf]);
}

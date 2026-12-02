// ============================================================
// Shared Asynchronous GLTF / Draco Asset Loader & Skinned Cloner
// Uses locally bundled /draco/gltf/ decoders (zero CDN dependency)
// and Three.js SkeletonUtils for safe multi-instance character cloning.
// ============================================================

import { Material, Mesh, Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { clone as cloneSkinnedHierarchy } from 'three/examples/jsm/utils/SkeletonUtils.js';

let loaderSingleton: GLTFLoader | null = null;
const gltfCache = new Map<string, Promise<GLTF | null>>();

function getLoader(): GLTFLoader | null {
  if (typeof window === 'undefined') return null;
  if (loaderSingleton) return loaderSingleton;

  const draco = new DRACOLoader();
  draco.setDecoderPath('/draco/gltf/');

  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  loaderSingleton = loader;
  return loader;
}

export function loadCinematicGLTF(url: string): Promise<GLTF | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const existing = gltfCache.get(url);
  if (existing) return existing;

  const loader = getLoader();
  if (!loader) return Promise.resolve(null);

  const promise = new Promise<GLTF | null>((resolve) => {
    loader.load(
      url,
      (gltf) => resolve(gltf),
      undefined,
      () => {
        gltfCache.delete(url);
        resolve(null);
      }
    );
  });

  gltfCache.set(url, promise);
  return promise;
}

/**
 * Deep-clones a loaded GLTF scene (preserving SkinnedMesh bone bindings safely)
 * and clones materials per instance so tinting/emissives stay isolated.
 */
export function cloneIsolatedGLTF(gltf: GLTF, castShadow = true): Object3D {
  const cloned = cloneSkinnedHierarchy(gltf.scene);
  cloned.traverse((obj) => {
    const mesh = obj as Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => m.clone());
      } else {
        mesh.material = (mesh.material as Material).clone();
      }
    }
  });
  return cloned;
}

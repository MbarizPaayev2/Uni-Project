// ============================================================
// Shared Asynchronous GLTF / Draco Asset Loader & Skinned Cloner
// Uses locally bundled /draco/gltf/ decoders (zero CDN dependency)
// and Three.js SkeletonUtils for safe multi-instance character cloning.
// ============================================================

import {
  Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  type SkinnedMesh,
} from 'three';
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
 * One transmissive pane makes three.js draw the whole scene a second time, every frame.
 * Car windows do not need real refraction: a thin tinted film over the same texture does it.
 */
function makePlainGlass(mat: MeshPhysicalMaterial): void {
  mat.transmission = 0;
  mat.transmissionMap = null;
  mat.transparent = true;
  mat.depthWrite = false;
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
       diffuseColor.rgb = mix(vec3(0.05, 0.07, 0.07), diffuseColor.rgb, smoothstep(0.0, 0.5, diffuseColor.a));
       diffuseColor.a = max(diffuseColor.a, 0.34);`
    );
  };
  mat.customProgramCacheKey = () => 'plain-glass';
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
    // A skinned body moves out of the box it was modelled in; everything else can be skipped when out of shot
    mesh.frustumCulled = !(mesh as SkinnedMesh).isSkinnedMesh;

    if (mesh.geometry) {
      mesh.geometry.userData.__sharedGltfGeometry = true;
    }

    if (mesh.material) {
      const upgradeMat = (m: Material): Material => {
        const clonedMat = m.clone();
        if (
          clonedMat instanceof MeshStandardMaterial ||
          clonedMat instanceof MeshPhysicalMaterial
        ) {
          clonedMat.flatShading = false;
          clonedMat.envMapIntensity = Math.max(clonedMat.envMapIntensity ?? 1.0, 1.15);
          clonedMat.needsUpdate = true;
          if (clonedMat instanceof MeshPhysicalMaterial && clonedMat.transmission > 0) makePlainGlass(clonedMat);
        }
        return clonedMat;
      };
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(upgradeMat);
      } else {
        mesh.material = upgradeMat(mesh.material as Material);
      }
    }
  });
  return cloned;
}

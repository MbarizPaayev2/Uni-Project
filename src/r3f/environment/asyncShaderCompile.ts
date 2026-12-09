// ============================================================
// Non-Blocking KHR_parallel_shader_compile Async Shader Warmup
// Compiles newly mounted R3F objects & shadow depth variants
// while their parent Group is visible=false, then reveals them
// only after gl.compileAsync completes so WebGL linking never
// stalls the browser main thread on first render.
// ============================================================

import {
  BackSide,
  Camera,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshDepthMaterial,
  Object3D,
  PlaneGeometry,
  RGBADepthPacking,
  Scene,
  Texture,
  WebGLRenderer,
} from 'three';

function nextFrameYield(): Promise<void> {
  if (typeof requestAnimationFrame === 'undefined') return Promise.resolve();
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

/**
 * Compiles all materials/programs on `object` asynchronously using Three.js
 * KHR_parallel_shader_compile (`gl.compileAsync`), then yields one frame.
 */
export async function compileObjectAsync(
  gl: WebGLRenderer,
  object: Object3D,
  camera: Camera,
  scene: Scene,
  delayFrames = 0
): Promise<void> {
  for (let i = 0; i < delayFrames; i++) {
    await nextFrameYield();
  }
  try {
    const context = gl.getContext();
    if (context && context.isContextLost()) return;
    await gl.compileAsync(object, camera, scene);
  } catch {
    // Context loss or disposal mid-compile: caller checks cancellation
  }
  await nextFrameYield();
}

const shadowWarmupRegistry = new WeakMap<WebGLRenderer, () => void>();

/**
 * Precompiles RGBADepthPacking shadow-pass programs (standard mesh, instanced
 * opaque wood/props, and alpha-tested foliage LOD0) asynchronously so the
 * first directional shadow pass never blocks the main thread.
 */
export async function precompileShadowDepthShadersAsync(
  gl: WebGLRenderer,
  camera: Camera,
  scene: Scene,
  foliageMap: Texture,
  foliageAlphaTest: number
): Promise<void> {
  if (shadowWarmupRegistry.has(gl)) return;

  const geo = new PlaneGeometry(0.01, 0.01);
  const stdDepthMat = new MeshDepthMaterial({
    depthPacking: RGBADepthPacking,
    side: BackSide,
  });
  const instDepthMat = new MeshDepthMaterial({
    depthPacking: RGBADepthPacking,
    side: BackSide,
  });
  const doubleDepthMat = new MeshDepthMaterial({
    depthPacking: RGBADepthPacking,
    side: DoubleSide,
  });
  const foliageDepthMat = new MeshDepthMaterial({
    depthPacking: RGBADepthPacking,
    map: foliageMap,
    alphaTest: foliageAlphaTest,
    side: DoubleSide,
  });

  const warmupGroup = new Group();
  warmupGroup.name = 'shadow-depth-shader-warmup';

  const mStd = new Mesh(geo, stdDepthMat);
  const mDouble = new Mesh(geo, doubleDepthMat);
  const mInstOpaque = new InstancedMesh(geo, instDepthMat, 1);
  const mInstFoliage = new InstancedMesh(geo, foliageDepthMat, 1);

  warmupGroup.add(mStd, mDouble, mInstOpaque, mInstFoliage);

  // Keep materials alive until canvas unmount so Three.js WebGLPrograms retains usedTimes >= 1
  shadowWarmupRegistry.set(gl, () => {
    geo.dispose();
    stdDepthMat.dispose();
    instDepthMat.dispose();
    doubleDepthMat.dispose();
    foliageDepthMat.dispose();
    mInstOpaque.dispose();
    mInstFoliage.dispose();
  });

  await compileObjectAsync(gl, warmupGroup, camera, scene);
}

export function disposeShadowDepthWarmup(gl: WebGLRenderer): void {
  const cleanup = shadowWarmupRegistry.get(gl);
  if (cleanup) {
    cleanup();
    shadowWarmupRegistry.delete(gl);
  }
}

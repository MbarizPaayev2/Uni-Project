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
  type Material,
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

const COMPILE_PATIENCE_MS = 12000;

/**
 * Same as `gl.compileAsync`, except that it always comes back. three.js waits
 * forever when a material is disposed while it is still compiling, and then
 * everything queued behind it (cars, helicopter, crew) would never appear.
 */
async function compilePrograms(gl: WebGLRenderer, object: Object3D, camera: Camera, scene: Scene): Promise<void> {
  const waiting = new Set(gl.compile(object, camera, scene) as unknown as Set<Material>);
  const giveUp = performance.now() + COMPILE_PATIENCE_MS;
  while (waiting.size > 0 && performance.now() < giveUp) {
    waiting.forEach((material) => {
      const program = gl.properties.get(material).currentProgram as { isReady(): boolean } | undefined;
      if (!program || program.isReady()) waiting.delete(material);
    });
    if (waiting.size > 0) await new Promise((resolve) => setTimeout(resolve, 10));
  }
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
    // Shadow-pass depth programs (skinned / morphed variants included) are not
    // covered by compileAsync: warm them through depth-material proxies so the
    // first shadow render of a newly revealed model never links a program.
    const proxies = buildShadowDepthProxies(object);
    await compilePrograms(gl, object, camera, scene);
    if (proxies) {
      await compilePrograms(gl, proxies, camera, scene);
      proxies.clear();
    }
    // Textures are uploaded lazily on first draw (texImage2D blocks the main
    // thread for large GLB maps). Upload them now, a few per frame.
    await uploadTexturesGradually(gl, object);
  } catch {
    // Context loss or disposal mid-compile: caller checks cancellation
  }
  await nextFrameYield();
}

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'lightMap',
  'displacementMap',
  'specularMap',
] as const;

const warmedTextures = new WeakSet<Texture>();

async function uploadTexturesGradually(gl: WebGLRenderer, object: Object3D): Promise<void> {
  const pending: Texture[] = [];
  object.traverse((o) => {
    const mat = (o as Mesh).material;
    if (!mat) return;
    const mats = Array.isArray(mat) ? mat : [mat];
    for (const m of mats) {
      const rec = m as unknown as Record<string, unknown>;
      for (const slot of TEXTURE_SLOTS) {
        const t = rec[slot];
        if (t && (t as Texture).isTexture && !warmedTextures.has(t as Texture)) {
          warmedTextures.add(t as Texture);
          pending.push(t as Texture);
        }
      }
    }
  });
  for (let i = 0; i < pending.length; i++) {
    const ctx = gl.getContext();
    if (ctx && ctx.isContextLost()) return;
    gl.initTexture(pending[i]);
    // ~2 uploads per frame keeps each frame well under budget
    if (i % 2 === 1) await nextFrameYield();
  }
}

const proxyDepthMats = {
  back: new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: BackSide }),
  double: new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide }),
};

function buildShadowDepthProxies(object: Object3D): Group | null {
  let group: Group | null = null;
  object.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !mesh.castShadow || (mesh as InstancedMesh).isInstancedMesh) return;
    // Only skinned / morphed meshes need distinct depth programs; static meshes
    // share the plain depth program warmed by precompileShadowDepthShadersAsync.
    const skinned = (mesh as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh === true;
    const morphed = !!mesh.geometry?.morphAttributes?.position;
    if (!skinned && !morphed) return;
    if (!group) group = new Group();
    const proxy = mesh.clone(false) as Mesh;
    proxy.material = proxyDepthMats.back;
    group.add(proxy);
    const proxy2 = mesh.clone(false) as Mesh;
    proxy2.material = proxyDepthMats.double;
    group.add(proxy2);
  });
  return group;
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

/**
 * Draws a not-yet-revealed model for two frames far below the terrain under
 * the camera (hidden by the ground's depth). This makes WebGL upload its
 * vertex buffers, bone textures and shadow-pass state ahead of time, so the
 * frame where the model first appears on screen no longer stalls.
 * The object must not have a parent yet; it is detached again afterwards.
 */
export async function warmDrawBelowGround(
  object: Object3D,
  parent: Object3D,
  camera: Camera,
  groundY: number
): Promise<void> {
  if (object.parent) return;
  const savedPos = object.position.clone();
  const forced: Object3D[] = [];
  const unculled: Object3D[] = [];
  object.traverse((o) => {
    if (!o.visible) {
      forced.push(o);
      o.visible = true;
    }
    if ((o as Mesh).isMesh && o.frustumCulled) {
      unculled.push(o);
      o.frustumCulled = false;
    }
  });
  object.position.set(camera.position.x, groundY - 120, camera.position.z);
  parent.add(object);
  object.updateMatrixWorld(true);
  await nextFrameYield();
  await nextFrameYield();
  parent.remove(object);
  object.position.copy(savedPos);
  object.updateMatrixWorld(true);
  for (const o of forced) o.visible = false;
  for (const o of unculled) o.frustumCulled = true;
}

// ============================================================
// Coordinated Off-Main-Thread + Incremental Forest Bootstrap
// Lifecycle: idle -> preparing -> rendering -> ready | error
// Features:
//   - Strict-mode / Replay single-flight deduplication + generationId guard
//   - Zero-copy transferable ArrayBuffer handoff from forestPrep.worker.ts
//   - Clean Worker termination immediately after handoff
//   - Graceful chunked main-thread fallback if Worker is unavailable or fails
// ============================================================

import { useForestInitStore } from '@/store/forestInitStore';
import {
  generateForestLayoutChunkedFallback,
  hasForestLayoutCached,
  hydrateForestLayoutIncremental,
} from './forestDistribution';
import { hydrateTerrainBuffers } from './ForestTerrain';
import {
  generateUnderstoryChunkedFallback,
  hasUnderstoryLayoutCached,
  hydrateUnderstoryIncremental,
} from './ForestUnderstory';
import type {
  ForestPreparedPayload,
  ForestPrepWorkerIn,
  ForestPrepWorkerOut,
} from './forestWorkerTypes';
import {
  buildForestTexturesIncremental,
  hasForestTexturesCached,
} from './proceduralTextures';
import {
  buildPropGeometriesIncremental,
  hasPropGeometriesCached,
} from './propGeometries';
import {
  buildTreeArchetypeGeometriesIncremental,
  hasTreeArchetypeGeometriesCached,
} from './treeGeometries';

let activeBootPromise: Promise<void> | null = null;
let activeBootGenId = -1;
let activeWorker: Worker | null = null;

function nextFrameYield(): Promise<void> {
  if (typeof requestAnimationFrame === 'undefined') return Promise.resolve();
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function isForceFallbackEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('forceForestFallback') === '1';
  } catch {
    return false;
  }
}

function terminateActiveWorker() {
  if (activeWorker) {
    try {
      activeWorker.terminate();
    } catch {
      // ignore
    }
    activeWorker = null;
  }
}

function runWorkerPreparation(
  generationId: number,
  terrainSegments: number
): Promise<ForestPreparedPayload> {
  return new Promise((resolve, reject) => {
    if (typeof Worker === 'undefined' || isForceFallbackEnabled()) {
      reject(new Error('Forest worker bypassed or unavailable'));
      return;
    }

    let worker: Worker;
    try {
      worker = new Worker(
        new URL('../../workers/forestPrep.worker.ts', import.meta.url)
      );
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    terminateActiveWorker();
    activeWorker = worker;

    const cleanup = () => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      worker.removeEventListener('messageerror', onMsgError);
      if (activeWorker === worker) {
        terminateActiveWorker();
      } else {
        try {
          worker.terminate();
        } catch {
          // ignore
        }
      }
    };

    const onMessage = (ev: MessageEvent<unknown>) => {
      const msg = ev.data as ForestPrepWorkerOut | null;
      if (!msg || typeof msg !== 'object') return;
      if (msg.generationId !== useForestInitStore.getState().generationId) {
        cleanup();
        reject(new Error('Stale worker generation cancelled'));
        return;
      }

      if (msg.type === 'PROGRESS') {
        useForestInitStore
          .getState()
          .setProgress('preparing', msg.progressPct * 0.55, msg.stageLabelAz);
        return;
      }

      if (msg.type === 'FOREST_ERROR') {
        cleanup();
        reject(new Error(msg.message));
        return;
      }

      if (msg.type === 'FOREST_READY') {
        cleanup();
        resolve(msg.payload);
      }
    };

    const onError = (ev: ErrorEvent) => {
      cleanup();
      reject(new Error(ev.message || 'Forest prep worker failed'));
    };

    const onMsgError = () => {
      cleanup();
      reject(new Error('Failed to deserialize forest prep worker payload'));
    };

    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.addEventListener('messageerror', onMsgError);

    const payload: ForestPrepWorkerIn = {
      type: 'PREPARE_FOREST',
      generationId,
      terrainSegments,
    };
    worker.postMessage(payload);
  });
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function isAllGpuReady(): boolean {
  const s = useForestInitStore.getState();
  return (
    s.envReady &&
    s.terrainGpuReady &&
    s.treesGpuReady &&
    s.propsGpuReady &&
    s.understoryGpuReady
  );
}

function waitForGpuReady(generationId: number, timeoutMs = 12000): Promise<void> {
  if (isAllGpuReady()) return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      unsub();
      clearTimeout(timer);
      resolve();
    };
    const unsub = useForestInitStore.subscribe((s) => {
      if (s.generationId !== generationId || isAllGpuReady()) {
        finish();
      }
    });
    const timer = setTimeout(finish, timeoutMs);
    if (useForestInitStore.getState().generationId !== generationId || isAllGpuReady()) {
      finish();
    }
  });
}

async function runBootstrapPipeline(
  generationId: number,
  terrainSegments: number
): Promise<void> {
  const store = useForestInitStore.getState();
  const isStale = () => useForestInitStore.getState().generationId !== generationId;

  const tBootStart = nowMs();
  let workerDurationMs = 0;
  let texturesDurationMs = 0;
  let layoutHydrateMs = 0;
  let treeGeomsDurationMs = 0;
  let understoryHydrateMs = 0;
  let usedFallback = false;

  // Fast path: Replay / remount with all singletons already resident
  if (
    hasForestTexturesCached() &&
    hasTreeArchetypeGeometriesCached() &&
    hasPropGeometriesCached() &&
    hasForestLayoutCached() &&
    hasUnderstoryLayoutCached()
  ) {
    store.markSubsystemReady('terrainReady');
    store.markSubsystemReady('texturesReady');
    store.markSubsystemReady('propsReady');
    store.markSubsystemReady('treesReady');
    store.markSubsystemReady('understoryReady');
    store.setProgress('rendering', 94, '3D səhnə hazırlanır...');
    await waitForGpuReady(generationId, 5000);
    if (isStale()) return;
    store.setProgress('ready', 100, 'Meşə mühiti hazırdır');
    return;
  }

  store.setProgress('preparing', 5, 'Meşə simulyasiyası arxa planda hazırlanır...');

  let payload: ForestPreparedPayload | null = null;
  try {
    payload = await runWorkerPreparation(generationId, terrainSegments);
    workerDurationMs = payload.workerDurationMs;
  } catch (err) {
    if (isStale()) return;
    // Graceful chunked main-thread fallback
    usedFallback = true;
    store.setUsedFallback(true);
    store.setProgress('preparing', 18, 'Meşə mərhələli şəkildə hazırlanır...');
    void err;
  }

  if (isStale()) return;
  const tHydrateStart = nowMs();

  if (payload) {
    // 1. Terrain buffers ready instantaneously from Worker
    hydrateTerrainBuffers(payload.terrain);
    store.markSubsystemReady('terrainReady');
    store.setProgress('preparing', 58, 'Torpaq və bitki teksturaları yığılır...');
    await nextFrameYield();
    if (isStale()) return;

    // 2. Build 7 CanvasTextures across yielded rAF slices
    const tTex0 = nowMs();
    await buildForestTexturesIncremental(payload.textures);
    texturesDurationMs = Math.round(nowMs() - tTex0);
    if (isStale()) return;
    store.markSubsystemReady('texturesReady');
    store.setProgress('preparing', 70, 'Relyef və düşərgə detalları yığılır...');
    await nextFrameYield();
    if (isStale()) return;

    // 3. Prop geometries + 32,000-tree metadata indexing
    const tLay0 = nowMs();
    await buildPropGeometriesIncremental();
    if (isStale()) return;
    await hydrateForestLayoutIncremental(payload.forest);
    layoutHydrateMs = Math.round(nowMs() - tLay0);
    if (isStale()) return;
    store.markSubsystemReady('propsReady');
    store.setProgress('preparing', 82, '32,000 ağac və 5 növ meşə örtüyü hazırlanır...');
    await nextFrameYield();
    if (isStale()) return;

    // 4. Incremental tree species geometries (1 species/frame)
    const tGeo0 = nowMs();
    await buildTreeArchetypeGeometriesIncremental();
    treeGeomsDurationMs = Math.round(nowMs() - tGeo0);
    if (isStale()) return;
    store.markSubsystemReady('treesReady');
    store.setProgress('preparing', 90, 'Meşəaltı bitki örtüyü yerləşdirilir...');
    await nextFrameYield();
    if (isStale()) return;

    // 5. Incremental understory indexing
    const tUnd0 = nowMs();
    await hydrateUnderstoryIncremental(payload.understory);
    understoryHydrateMs = Math.round(nowMs() - tUnd0);
    if (isStale()) return;
    store.markSubsystemReady('understoryReady');
  } else {
    // Graceful chunked main-thread fallback (keeps main thread <= 6–12ms slices)
    store.markSubsystemReady('terrainReady');
    store.setProgress('preparing', 32, 'Teksturalar mərhələli yaradılır...');
    const tTex0 = nowMs();
    await buildForestTexturesIncremental();
    texturesDurationMs = Math.round(nowMs() - tTex0);
    if (isStale()) return;
    store.markSubsystemReady('texturesReady');
    await nextFrameYield();

    store.setProgress('preparing', 50, 'Qayalar və ağac paylanması hesablanır...');
    const tLay0 = nowMs();
    await buildPropGeometriesIncremental();
    const forestBufs = await generateForestLayoutChunkedFallback();
    if (isStale()) return;
    await hydrateForestLayoutIncremental(forestBufs);
    layoutHydrateMs = Math.round(nowMs() - tLay0);
    store.markSubsystemReady('propsReady');
    await nextFrameYield();

    store.setProgress('preparing', 76, 'Ağac növləri qurulur...');
    const tGeo0 = nowMs();
    await buildTreeArchetypeGeometriesIncremental();
    treeGeomsDurationMs = Math.round(nowMs() - tGeo0);
    if (isStale()) return;
    store.markSubsystemReady('treesReady');
    await nextFrameYield();

    store.setProgress('preparing', 90, 'Meşəaltı bitki örtüyü tamamlanır...');
    const tUnd0 = nowMs();
    const underBufs = await generateUnderstoryChunkedFallback();
    if (isStale()) return;
    await hydrateUnderstoryIncremental(underBufs);
    understoryHydrateMs = Math.round(nowMs() - tUnd0);
    store.markSubsystemReady('understoryReady');
  }

  if (isStale()) return;

  // Wait for async PMREM + KHR_parallel_shader_compile across Terrain, Props, Understory & Trees
  const tGpu0 = nowMs();
  store.setProgress('rendering', 95, '3D səhnə və shaderlər hazırlanır...');
  await waitForGpuReady(generationId, 12000);
  if (isStale()) return;
  await nextFrameYield();
  if (isStale()) return;

  const tDone = nowMs();
  if (typeof window !== 'undefined') {
    (window as unknown as { __FOREST_BOOT_TIMINGS__?: unknown }).__FOREST_BOOT_TIMINGS__ = {
      workerDurationMs,
      texturesDurationMs,
      layoutHydrateMs,
      treeGeomsDurationMs,
      understoryHydrateMs,
      hydrateDurationMs: Math.round(tGpu0 - tHydrateStart),
      gpuCompileWaitMs: Math.round(tDone - tGpu0),
      totalBootMs: Math.round(tDone - tBootStart),
      usedFallback,
    };
  }

  store.setProgress('ready', 100, 'Meşə mühiti hazırdır');
}

export function ensureForestPrepared(terrainSegments: number): Promise<void> {
  const state = useForestInitStore.getState();
  if (state.phase === 'ready') {
    return Promise.resolve();
  }
  if (activeBootPromise && activeBootGenId === state.generationId) {
    return activeBootPromise;
  }

  const genId = state.generationId;
  activeBootGenId = genId;
  activeBootPromise = runBootstrapPipeline(genId, terrainSegments)
    .catch((err) => {
      if (useForestInitStore.getState().generationId === genId) {
        useForestInitStore
          .getState()
          .setError(err instanceof Error ? err.message : 'Meşə yükləmə xətası');
      }
    })
    .finally(() => {
      if (activeBootGenId === genId) {
        activeBootPromise = null;
      }
    });

  return activeBootPromise;
}

export function cancelForestPrepWorker(): void {
  terminateActiveWorker();
}

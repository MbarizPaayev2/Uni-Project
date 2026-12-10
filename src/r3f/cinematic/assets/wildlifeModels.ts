// ============================================================
// Wildlife GLTF Ensemble Loader, Scale Normalization & Animation Mixer
// Loads rigged CC0 wildlife GLBs in parallel, normalizes real-world scales,
// seats feet flush at y = 0 inside a slope-aligning tiltPivot, and manages
// smooth cross-faded AnimationMixer playback with desynchronized phases.
// ============================================================

import {
  AnimationAction,
  AnimationClip,
  AnimationMixer,
  Box3,
  Group,
  LoopRepeat,
  Mesh,
  Object3D,
  Vector3,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cloneIsolatedGLTF, loadCinematicGLTF } from './assetLoader';

export type WildlifeSpecies = 'stag' | 'deer' | 'fox' | 'rabbit' | 'forest_bird';
export type WildlifeAnimState = 'idle' | 'eat' | 'walk' | 'run' | 'fly';

export const WILDLIFE_MODEL_URLS = [
  '/models/stag.glb',
  '/models/deer.glb',
  '/models/fox.glb',
  '/models/rabbit.glb',
  '/models/forest_bird.glb',
] as const;

export interface WildlifeActor {
  id: string;
  species: WildlifeSpecies;
  root: Group;
  modelRoot: Object3D;
  tiltPivot: Group; // for smooth terrain slope pitch alignment
  mixer: AnimationMixer;
  actions: Partial<Record<WildlifeAnimState, AnimationAction>>;
  currentState: WildlifeAnimState;
  activeAction: AnimationAction | null;
  meshes: Mesh[];
  shadowEnabled: boolean;
}

export interface WildlifeEnsemble {
  stag: WildlifeActor | null;
  does: WildlifeActor[];
  fox: WildlifeActor | null;
  rabbits: WildlifeActor[];
  birds: WildlifeActor[];
  all: WildlifeActor[];
}

interface RawGltfMetrics {
  size: Vector3;
  minY: number;
}

const CLIP_NAME_MAP: Record<WildlifeSpecies, Partial<Record<WildlifeAnimState, string[]>>> = {
  stag: {
    idle: ['AnimalArmature|Idle'],
    eat: ['AnimalArmature|Eating'],
    walk: ['AnimalArmature|Walk'],
    run: ['AnimalArmature|Gallop'],
  },
  deer: {
    idle: ['AnimalArmature|Idle'],
    eat: ['AnimalArmature|Eating'],
    walk: ['AnimalArmature|Walk'],
    run: ['AnimalArmature|Gallop'],
  },
  fox: {
    idle: ['AnimalArmature|Idle'],
    eat: ['AnimalArmature|Eating'],
    walk: ['AnimalArmature|Walk'],
    run: ['AnimalArmature|Gallop'],
  },
  rabbit: {
    idle: ['Idle'],
    eat: ['Eat'],
    walk: ['Hop'],
    run: ['Hop'],
  },
  forest_bird: {
    fly: ['storkFly_B_'],
    idle: ['storkFly_B_'],
    walk: ['storkFly_B_'],
    run: ['storkFly_B_'],
  },
};

const FALLBACK_ORDER: WildlifeAnimState[] = ['walk', 'idle', 'fly', 'eat', 'run'];

function measureRawGltf(gltf: GLTF): RawGltfMetrics {
  gltf.scene.updateMatrixWorld(true);
  const box = new Box3().setFromObject(gltf.scene);
  const size = box.getSize(new Vector3());
  const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
  return { size, minY };
}

function findAnimationClip(
  clips: AnimationClip[],
  candidates: string[] | undefined,
  allowFirstFallback: boolean
): AnimationClip | undefined {
  if (clips.length === 0) return undefined;
  if (candidates) {
    for (const name of candidates) {
      const exact = clips.find((c) => c.name === name);
      if (exact) return exact;
    }
    for (const name of candidates) {
      const lower = name.toLowerCase();
      const partial = clips.find((c) => c.name.toLowerCase().includes(lower));
      if (partial) return partial;
    }
  }
  return allowFirstFallback ? clips[0] : undefined;
}

function getStaggeredPhaseOffset(index: number, species: WildlifeSpecies): number {
  const base = (index * 0.73 + (species === 'forest_bird' ? 0.37 : 0.19)) % 2.4;
  return base;
}

function buildWildlifeActor(
  id: string,
  species: WildlifeSpecies,
  gltf: GLTF,
  metrics: RawGltfMetrics,
  targetSize: number,
  sizeAxis: 'x' | 'y',
  actorIndex: number
): WildlifeActor {
  const castShadow = species !== 'forest_bird';
  const modelRoot = cloneIsolatedGLTF(gltf, castShadow);
  const denom = Math.max(0.001, sizeAxis === 'x' ? metrics.size.x : metrics.size.y);
  const scale = targetSize / denom;

  modelRoot.scale.setScalar(scale);
  modelRoot.position.set(0, -metrics.minY * scale, 0);

  const tiltPivot = new Group();
  tiltPivot.name = `${id}_tilt`;
  tiltPivot.rotation.order = 'YXZ';
  tiltPivot.add(modelRoot);

  const root = new Group();
  root.name = id;
  root.visible = false;
  root.add(tiltPivot);

  const meshes: Mesh[] = [];
  modelRoot.traverse((obj) => {
    const mesh = obj as Mesh;
    if (mesh.isMesh) {
      meshes.push(mesh);
    }
  });

  const mixer = new AnimationMixer(modelRoot);
  const actions: Partial<Record<WildlifeAnimState, AnimationAction>> = {};
  const speciesMap = CLIP_NAME_MAP[species];

  const states: WildlifeAnimState[] = ['idle', 'eat', 'walk', 'run', 'fly'];
  for (const st of states) {
    const clip = findAnimationClip(
      gltf.animations,
      speciesMap[st],
      species === 'forest_bird'
    );
    if (clip) {
      const action = mixer.clipAction(clip);
      action.setLoop(LoopRepeat, Infinity);
      action.enabled = true;
      actions[st] = action;
    }
  }

  const startState: WildlifeAnimState = species === 'forest_bird' ? 'fly' : 'idle';
  const startAction =
    actions[startState] ??
    actions.idle ??
    actions.walk ??
    actions.fly ??
    Object.values(actions)[0] ??
    null;

  if (startAction) {
    startAction.reset();
    startAction.enabled = true;
    startAction.setEffectiveWeight(1);
    startAction.setEffectiveTimeScale(1);
    startAction.play();
    const clipDur = Math.max(0.2, startAction.getClip().duration || 1);
    mixer.setTime(getStaggeredPhaseOffset(actorIndex, species) % clipDur);
  }

  return {
    id,
    species,
    root,
    modelRoot,
    tiltPivot,
    mixer,
    actions,
    currentState: startState,
    activeAction: startAction,
    meshes,
    shadowEnabled: castShadow,
  };
}

function resolveAvailableAction(
  actor: WildlifeActor,
  targetState: WildlifeAnimState
): { state: WildlifeAnimState; action: AnimationAction | null } {
  const direct = actor.actions[targetState];
  if (direct) return { state: targetState, action: direct };

  for (const fb of FALLBACK_ORDER) {
    const action = actor.actions[fb];
    if (action) return { state: fb, action };
  }
  return { state: targetState, action: actor.activeAction };
}

export async function loadWildlifeEnsemble(): Promise<WildlifeEnsemble | null> {
  const [stagGltf, deerGltf, foxGltf, rabbitGltf, birdGltf] = await Promise.all([
    loadCinematicGLTF('/models/stag.glb'),
    loadCinematicGLTF('/models/deer.glb'),
    loadCinematicGLTF('/models/fox.glb'),
    loadCinematicGLTF('/models/rabbit.glb'),
    loadCinematicGLTF('/models/forest_bird.glb'),
  ]);

  if (!stagGltf && !deerGltf && !foxGltf && !rabbitGltf && !birdGltf) {
    return null;
  }

  const all: WildlifeActor[] = [];
  let idx = 0;

  let stag: WildlifeActor | null = null;
  if (stagGltf) {
    const metrics = measureRawGltf(stagGltf);
    stag = buildWildlifeActor('stag_1', 'stag', stagGltf, metrics, 1.65, 'y', idx++);
    all.push(stag);
  }

  const does: WildlifeActor[] = [];
  if (deerGltf) {
    const metrics = measureRawGltf(deerGltf);
    const doe1 = buildWildlifeActor('doe_1', 'deer', deerGltf, metrics, 1.12, 'y', idx++);
    const doe2 = buildWildlifeActor('doe_2', 'deer', deerGltf, metrics, 1.04, 'y', idx++);
    does.push(doe1, doe2);
    all.push(doe1, doe2);
  }

  let fox: WildlifeActor | null = null;
  if (foxGltf) {
    const metrics = measureRawGltf(foxGltf);
    fox = buildWildlifeActor('fox_1', 'fox', foxGltf, metrics, 0.48, 'y', idx++);
    all.push(fox);
  }

  const rabbits: WildlifeActor[] = [];
  if (rabbitGltf) {
    const metrics = measureRawGltf(rabbitGltf);
    const r1 = buildWildlifeActor('rabbit_1', 'rabbit', rabbitGltf, metrics, 0.29, 'y', idx++);
    const r2 = buildWildlifeActor('rabbit_2', 'rabbit', rabbitGltf, metrics, 0.25, 'y', idx++);
    rabbits.push(r1, r2);
    all.push(r1, r2);
  }

  const birds: WildlifeActor[] = [];
  if (birdGltf) {
    const metrics = measureRawGltf(birdGltf);
    const spanVariations = [0.92, 1.04, 0.86, 0.98, 1.02, 0.89];
    for (let i = 0; i < 6; i++) {
      const bird = buildWildlifeActor(
        `bird_${i + 1}`,
        'forest_bird',
        birdGltf,
        metrics,
        0.96 * spanVariations[i],
        'x',
        idx++
      );
      birds.push(bird);
      all.push(bird);
    }
  }

  if (all.length === 0) return null;

  return {
    stag,
    does,
    fox,
    rabbits,
    birds,
    all,
  };
}

export function updateWildlifeActorAnim(
  actor: WildlifeActor,
  targetState: WildlifeAnimState,
  dt: number,
  animSpeedScale: number
): void {
  const { state: resolvedState, action: nextAction } = resolveAvailableAction(actor, targetState);
  const clampedScale = Math.max(0.25, Math.min(2.4, animSpeedScale));

  if (nextAction && (resolvedState !== actor.currentState || actor.activeAction !== nextAction)) {
    const prevAction = actor.activeAction;
    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    nextAction.setEffectiveTimeScale(clampedScale);
    nextAction.play();

    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, 0.35, false);
    }

    actor.activeAction = nextAction;
    actor.currentState = resolvedState;
  } else if (actor.activeAction) {
    actor.activeAction.setEffectiveTimeScale(clampedScale);
  }

  if (dt > 0) {
    actor.mixer.update(dt);
  }
}

export function resetWildlifeMixers(ensemble: WildlifeEnsemble, tSec: number): void {
  const baseT = Math.max(0, tSec);
  for (let i = 0; i < ensemble.all.length; i++) {
    const actor = ensemble.all[i];
    actor.mixer.stopAllAction();

    const targetState: WildlifeAnimState =
      actor.species === 'forest_bird' ? 'fly' : actor.currentState;
    const { state: resolvedState, action } = resolveAvailableAction(actor, targetState);

    if (action) {
      action.reset();
      action.enabled = true;
      action.setEffectiveWeight(1);
      action.setEffectiveTimeScale(1);
      action.play();
      actor.activeAction = action;
      actor.currentState = resolvedState;

      const clipDur = Math.max(0.2, action.getClip().duration || 1);
      const offset = getStaggeredPhaseOffset(i, actor.species);
      actor.mixer.setTime((baseT + offset) % clipDur);
    }
  }
}

export function disposeWildlifeEnsemble(ensemble: WildlifeEnsemble): void {
  for (const actor of ensemble.all) {
    actor.mixer.stopAllAction();
    actor.mixer.uncacheRoot(actor.modelRoot);

    for (const mesh of actor.meshes) {
      if (mesh.geometry && !mesh.geometry.userData.__sharedGltfGeometry) {
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          for (const mat of mesh.material) {
            mat.dispose();
          }
        } else {
          mesh.material.dispose();
        }
      }
    }

    actor.root.removeFromParent();
  }
}

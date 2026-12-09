// ============================================================
// Realistic Skeletal GLB Human Characters & Pose Animator
// Uses verified CC0 Quaternius rigged GLB skeletons (49-51 bones)
// with character-space rest-pose quaternion retargeting so limbs
// articulate anatomically cleanly without T-poses or clipping.
// ============================================================

import {
  Box3,
  Color,
  CylinderGeometry,
  Euler,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cloneIsolatedGLTF, loadCinematicGLTF } from './assetLoader';

export type HumanRole = 'father' | 'mother' | 'son' | 'daughter' | 'firefighter';

export type HumanPoseMode =
  | 'tend_bbq'
  | 'eat_sit'
  | 'eat_sit_mat'
  | 'play_tag'
  | 'cleanup_reach'
  | 'carry_walk'
  | 'carry_box'
  | 'carry_side'
  | 'reach_table'
  | 'sit_car'
  | 'walk'
  | 'firefighter_advance'
  | 'firefighter_hose'
  | 'inspect';

interface BoneBindData {
  bone: Object3D;
  restQuat: Quaternion;
  restPos: Vector3;
  worldRestQuat: Quaternion;
  invWorldRestQuat: Quaternion;
}

export interface HumanRig {
  role: HumanRole;
  root: Group;
  modelRoot: Object3D;
  bones: Record<string, BoneBindData>;
  handMountR: Group;
  handMountL: Group;
  backMount: Group;
  nozzleTipLocal: Vector3;
  heightMeters: number;
  baseModelY: number;
  dims: { hipsHeight: number; shinLength: number; thighLength: number };
  gait: {
    initialized: boolean;
    phase: number;
    move: number;
    lastT: number;
    lastX: number;
    lastZ: number;
  };
  /** Flat bone list + scratch buffer used for pose cross-fades. */
  boneList: BoneBindData[];
  blendBuf: Quaternion[];
}

const ROLE_CONFIG: Record<
  HumanRole,
  { url: string; height: number; tintOverrides?: Record<string, string> }
> = {
  father: {
    url: '/models/father.glb',
    height: 1.8,
    tintOverrides: {
      // Olive field jacket & tan outdoor trousers matching reference sheet
      White: '#4d5d42',
      LightBlue: '#8c785c',
      Purple: '#8c785c',
    },
  },
  mother: {
    url: '/models/mother.glb',
    height: 1.66,
    tintOverrides: {
      // Beige jacket & blue denim jeans matching reference sheet
      White: '#cbb99f',
      Orange: '#335174',
      Brown: '#4b362a',
    },
  },
  son: {
    url: '/models/son.glb',
    height: 1.38,
    tintOverrides: {
      // Blue jacket & dark trousers matching reference sheet
      Purple: '#34577c',
      LightBlue: '#3b4454',
    },
  },
  daughter: {
    url: '/models/daughter.glb',
    height: 1.24,
    tintOverrides: {
      // Soft rose summer dress (model material is named "LimeGreen")
      LimeGreen: '#c46d86',
    },
  },
  firefighter: {
    url: '/models/firefighter.glb',
    height: 1.82,
    tintOverrides: {
      // Euro firefighter: yellow helmet + charcoal-olive bunker gear w/ neon-lime reflective bands
      Worker_Yellow: '#e6c322',
      Worker_Vest: '#d9e026',
      LightBrown: '#33362d',
      Brown: '#262922',
      Brown2: '#33362d',
      Grey: '#232620',
      Black: '#161816',
    },
  },
};

const tmpWorldDelta = new Quaternion();
const tmpLocalDelta = new Quaternion();
const tmpEuler = new Euler(0, 0, 0, 'YXZ');

function applyBoneWorldDelta(
  ctrl: BoneBindData | undefined,
  pitchX: number,
  yawY: number,
  rollZ: number
): void {
  if (!ctrl) return;
  tmpEuler.set(pitchX, yawY, rollZ, 'YXZ');
  tmpWorldDelta.setFromEuler(tmpEuler);
  // q_local_delta = inv(W_rest) * delta_world * W_rest
  tmpLocalDelta
    .copy(ctrl.invWorldRestQuat)
    .multiply(tmpWorldDelta)
    .multiply(ctrl.worldRestQuat);
  ctrl.bone.quaternion.copy(ctrl.restQuat).multiply(tmpLocalDelta);
}

function resetAllBones(rig: HumanRig): void {
  for (const key in rig.bones) {
    const b = rig.bones[key];
    b.bone.quaternion.copy(b.restQuat);
    b.bone.position.copy(b.restPos);
  }
}

function attachFirefighterGear(
  chestBone: Object3D | undefined,
  handRBone: Object3D | undefined,
  headBone: Object3D | undefined
): void {
  const boneWorldScale = new Vector3(1, 1, 1);

  if (chestBone) {
    chestBone.updateMatrixWorld(true);
    chestBone.getWorldScale(boneWorldScale);
    const invS = 1 / Math.max(0.001, boneWorldScale.x);

    const packMat = new MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.34,
      metalness: 0.3,
    });
    const valveMat = new MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.28,
      metalness: 0.8,
    });
    const strapMat = new MeshStandardMaterial({ color: '#18181b', roughness: 0.85 });

    // Dual sculpted SCBA compressed-air cylinders mounted squarely onto torso back (-Z)
    const scba = new Group();
    scba.name = 'scba-air-pack';
    const chestWorldQ = new Quaternion();
    chestBone.getWorldQuaternion(chestWorldQ);
    scba.quaternion.copy(chestWorldQ.invert());
    scba.scale.setScalar(invS);
    scba.position.set(0, 0, 0);

    for (const sx of [-0.072, 0.072]) {
      const tank = new Mesh(new CylinderGeometry(0.052, 0.052, 0.34, 12), packMat);
      tank.position.set(sx, 0.02, -0.155);
      tank.castShadow = true;
      const dome = new Mesh(new SphereGeometry(0.052, 10, 8), valveMat);
      dome.position.set(sx, 0.19, -0.155);
      scba.add(tank, dome);
    }
    const cradle = new Mesh(new CylinderGeometry(0.145, 0.145, 0.045, 10), strapMat);
    cradle.scale.set(1.0, 1.0, 0.72);
    cradle.position.set(0, 0.01, -0.02);
    scba.add(cradle);
    chestBone.add(scba);
  }

  if (headBone) {
    headBone.updateMatrixWorld(true);
    headBone.getWorldScale(boneWorldScale);
    const invS = 1 / Math.max(0.001, boneWorldScale.x);

    const visorMat = new MeshStandardMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.55,
      roughness: 0.12,
      metalness: 0.45,
    });
    const headWorldQ = new Quaternion();
    headBone.getWorldQuaternion(headWorldQ);
    const visorHolder = new Group();
    visorHolder.quaternion.copy(headWorldQ.invert());
    visorHolder.scale.setScalar(invS);

    const visor = new Mesh(
      new CylinderGeometry(0.128, 0.128, 0.064, 16, 1, true, -0.95, 1.9),
      visorMat
    );
    visor.position.set(0, 0.095, 0.012);
    visorHolder.add(visor);
    headBone.add(visorHolder);
  }

  if (handRBone) {
    handRBone.updateMatrixWorld(true);
    handRBone.getWorldScale(boneWorldScale);
    const invS = 1 / Math.max(0.001, boneWorldScale.x);

    const brassMat = new MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.28,
      metalness: 0.82,
    });
    const rubberMat = new MeshStandardMaterial({ color: '#18181b', roughness: 0.85 });

    const handWorldQ = new Quaternion();
    handRBone.getWorldQuaternion(handWorldQ);
    const nozzleGroup = new Group();
    nozzleGroup.quaternion.copy(handWorldQ.invert());
    nozzleGroup.scale.setScalar(invS);

    // Aligned along -X (right-hand T-pose axis -> aims forward along +Z when arm drops & pitches)
    const grip = new Mesh(new CylinderGeometry(0.024, 0.028, 0.2, 10), rubberMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(-0.08, -0.02, 0.0);

    const barrel = new Mesh(new CylinderGeometry(0.02, 0.032, 0.18, 12), brassMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(-0.24, -0.02, 0.0);

    nozzleGroup.add(grip, barrel);
    handRBone.add(nozzleGroup);
  }
}

export function buildCharacterRigFromGLTF(
  role: HumanRole,
  gltf: GLTF
): HumanRig {
  const cfg = ROLE_CONFIG[role];
  const root = new Group();
  root.name = `human-${role}`;

  const model = cloneIsolatedGLTF(gltf, true);
  model.updateMatrixWorld(true);

  // Normalize height & ensure feet rest squarely at y = 0
  const box = new Box3().setFromObject(model);
  const rawH = Math.max(0.1, box.max.y - box.min.y);
  const s = cfg.height / rawH;
  model.scale.setScalar(s);
  model.updateMatrixWorld(true);

  const boxScaled = new Box3().setFromObject(model);
  const baseModelY = -boxScaled.min.y;
  model.position.set(0, baseModelY, 0);
  model.updateMatrixWorld(true);
  root.add(model);

  // Differentiate clothing materials cleanly without destroying shading
  if (cfg.tintOverrides) {
    model.traverse((obj) => {
      const m = obj as Mesh;
      if (!m.isMesh || !m.material) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => {
        const std = mat as MeshStandardMaterial;
        if (!std || !std.name) return;
        const hex = cfg.tintOverrides?.[std.name];
        if (hex && std.color) {
          std.color.set(hex);
          if (role === 'firefighter' && std.name === 'Worker_Vest') {
            std.emissive = new Color('#9ec418');
            std.emissiveIntensity = 0.25;
          }
        }
      });
    });
  }

  // Bind every skeletal joint cleanly with world-rest inverse basis
  const bones: Record<string, BoneBindData> = {};
  model.traverse((obj) => {
    if ((obj as { isBone?: boolean }).isBone && obj.name) {
      const worldQ = new Quaternion();
      obj.getWorldQuaternion(worldQ);
      bones[obj.name] = {
        bone: obj,
        restQuat: obj.quaternion.clone(),
        restPos: obj.position.clone(),
        worldRestQuat: worldQ,
        invWorldRestQuat: worldQ.clone().invert(),
      };
    }
  });

  // Skeleton proportions (in root space) for grounded sitting / gait math
  const wp = (name: string) => {
    const bd = bones[name];
    return bd ? bd.bone.getWorldPosition(new Vector3()) : new Vector3();
  };
  const hipsP = wp('Hips');
  const kneeP = wp('LowerLegL');
  const ankleP = wp('FootL');
  const dims = {
    hipsHeight: hipsP.y,
    thighLength: hipsP.distanceTo(kneeP),
    shinLength: kneeP.distanceTo(ankleP) + ankleP.y,
  };

  // Hand & Back mounts anchored onto actual skeleton bones for physical carrying
  const ws = new Vector3(1, 1, 1);
  const handMountR = new Group();
  handMountR.name = 'hand-mount-r';
  if (bones.HandR) {
    bones.HandR.bone.updateMatrixWorld(true);
    bones.HandR.bone.getWorldScale(ws);
    const invQ = new Quaternion();
    bones.HandR.bone.getWorldQuaternion(invQ);
    handMountR.quaternion.copy(invQ.invert());
    handMountR.scale.setScalar(1 / Math.max(0.001, ws.x));
    bones.HandR.bone.add(handMountR);
  } else {
    root.add(handMountR);
  }

  const handMountL = new Group();
  handMountL.name = 'hand-mount-l';
  if (bones.HandL) {
    bones.HandL.bone.updateMatrixWorld(true);
    bones.HandL.bone.getWorldScale(ws);
    const invQ = new Quaternion();
    bones.HandL.bone.getWorldQuaternion(invQ);
    handMountL.quaternion.copy(invQ.invert());
    handMountL.scale.setScalar(1 / Math.max(0.001, ws.x));
    bones.HandL.bone.add(handMountL);
  } else {
    root.add(handMountL);
  }

  const backMount = new Group();
  backMount.name = 'back-mount';
  if (bones.Chest) {
    bones.Chest.bone.updateMatrixWorld(true);
    bones.Chest.bone.getWorldScale(ws);
    const invQ = new Quaternion();
    bones.Chest.bone.getWorldQuaternion(invQ);
    backMount.quaternion.copy(invQ.invert());
    backMount.scale.setScalar(1 / Math.max(0.001, ws.x));
    bones.Chest.bone.add(backMount);
  } else {
    root.add(backMount);
  }

  if (role === 'firefighter') {
    attachFirefighterGear(
      bones.Chest?.bone,
      bones.HandR?.bone,
      bones.Head?.bone
    );
  }

  return {
    role,
    root,
    modelRoot: model,
    bones,
    handMountR,
    handMountL,
    backMount,
    nozzleTipLocal: new Vector3(0, 1.02 * (cfg.height / 1.8), 0.55),
    heightMeters: cfg.height,
    baseModelY,
    dims,
    gait: { initialized: false, phase: 0, move: 0, lastT: 0, lastX: 0, lastZ: 0 },
    boneList: Object.values(bones),
    blendBuf: Object.values(bones).map(() => new Quaternion()),
  };
}

export interface LoadedHumanRoster {
  father: HumanRig;
  mother: HumanRig;
  son: HumanRig;
  daughter: HumanRig;
  firefighters: HumanRig[];
}

export async function loadAllCharacterRigs(): Promise<LoadedHumanRoster | null> {
  const [f, m, s, d, ff] = await Promise.all([
    loadCinematicGLTF(ROLE_CONFIG.father.url),
    loadCinematicGLTF(ROLE_CONFIG.mother.url),
    loadCinematicGLTF(ROLE_CONFIG.son.url),
    loadCinematicGLTF(ROLE_CONFIG.daughter.url),
    loadCinematicGLTF(ROLE_CONFIG.firefighter.url),
  ]);

  if (!f || !m || !s || !d || !ff) return null;

  return {
    father: buildCharacterRigFromGLTF('father', f),
    mother: buildCharacterRigFromGLTF('mother', m),
    son: buildCharacterRigFromGLTF('son', s),
    daughter: buildCharacterRigFromGLTF('daughter', d),
    firefighters: [
      buildCharacterRigFromGLTF('firefighter', ff),
      buildCharacterRigFromGLTF('firefighter', ff),
      buildCharacterRigFromGLTF('firefighter', ff),
    ],
  };
}

// ─── Procedural Pose Animator ─────────────────────────────────
// All deltas are expressed in the character's REST (T-pose) world frame.
// Character faces +Z, +Y is up, character-left is +X.
//   • Spine/legs: pitch +X  -> lean / swing BACKWARD, -X -> forward.
//   • T-pose arms lie along ±X, so an ELBOW bends about the vertical (Y)
//     axis in rest space (pitching a forearm only twists it — this was the
//     cause of the old splayed "zombie" arms and flipped palms).
//   • Child deltas compose with their parents' deltas (proper FK).

type Side = 'L' | 'R';

/** Roll that brings a T-pose upper arm down beside the body. */
const ARM_HANG = 1.5;

/** Two-handed front carry (cooler held by its side handles). */
export const CARRY_BOX = { forward: 0.34, abduct: 0.44, elbow: 0.3, twist: 0.2 };
/** One-handed carry at the right side (basket / bag hanging by its handle). */
export const CARRY_SIDE = { abduct: 0.22, lean: 0.07 };

const LOCOMOTION_POSES: ReadonlySet<HumanPoseMode> = new Set<HumanPoseMode>([
  'walk',
  'carry_walk',
  'carry_box',
  'carry_side',
  'play_tag',
  'firefighter_advance',
]);

let debugTimeDrivenGait = false;
/** Test harness only: drive gait from time instead of travelled distance. */
export function setDebugTimeDrivenGait(v: boolean): void {
  debugTimeDrivenGait = v;
}

function bone(rig: HumanRig, name: string): BoneBindData | undefined {
  return rig.bones[name];
}

function setArm(
  rig: HumanRig,
  side: Side,
  forward: number,
  abduct: number,
  elbow: number,
  twist = 0,
  inward = 0
): void {
  const s = side === 'L' ? -1 : 1;
  // Rz (drop) -> Rx (swing forward) -> Ry (bring across body)
  applyBoneWorldDelta(bone(rig, `UpperArm${side}`), -forward, s * inward, s * (ARM_HANG - abduct));
  // Elbow flexion = rotation about vertical axis in T-pose space
  applyBoneWorldDelta(bone(rig, `LowerArm${side}`), twist, s * elbow, 0);
}

function setLeg(
  rig: HumanRig,
  side: Side,
  thigh: number,
  knee: number,
  foot: number,
  spread = 0,
  thighYaw = 0
): void {
  const s = side === 'L' ? 1 : -1;
  applyBoneWorldDelta(bone(rig, `UpperLeg${side}`), thigh, s * thighYaw, s * spread);
  applyBoneWorldDelta(bone(rig, `LowerLeg${side}`), knee, 0, 0);
  applyBoneWorldDelta(bone(rig, `Foot${side}`), foot, 0, 0);
}

const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
function curlHand(rig: HumanRig, side: Side, curl: number): void {
  const s = side === 'L' ? -1 : 1;
  for (const f of FINGERS) {
    for (let seg = 2; seg <= 4; seg++) {
      applyBoneWorldDelta(bone(rig, `${f}${seg}${side}`), 0, 0, s * curl * (seg === 2 ? 0.8 : 1));
    }
  }
  applyBoneWorldDelta(bone(rig, `Thumb2${side}`), 0, s * curl * 0.35, 0);
  applyBoneWorldDelta(bone(rig, `Thumb3${side}`), 0, s * curl * 0.35, 0);
}

function setSpine(rig: HumanRig, pitch: number, yaw = 0, roll = 0): void {
  applyBoneWorldDelta(bone(rig, 'Abdomen'), pitch * 0.4, yaw * 0.35, roll * 0.4);
  applyBoneWorldDelta(bone(rig, 'Torso'), pitch * 0.3, yaw * 0.3, roll * 0.3);
  applyBoneWorldDelta(bone(rig, 'Chest'), pitch * 0.3, yaw * 0.35, roll * 0.3);
}

function setHead(rig: HumanRig, pitch: number, yaw: number): void {
  applyBoneWorldDelta(bone(rig, 'Neck'), pitch * 0.45, yaw * 0.45, 0);
  applyBoneWorldDelta(bone(rig, 'Head'), pitch * 0.55, yaw * 0.55, 0);
}

/** Advance the gait phase from real travelled distance -> no foot sliding. */
function advanceGait(rig: HumanRig, timeSec: number, strideLen: number): { phase: number; move: number } {
  const g = rig.gait;
  const p = rig.root.position;
  if (debugTimeDrivenGait) {
    return { phase: timeSec * (2 * Math.PI) * 0.9, move: 1 };
  }
  const dt = timeSec - g.lastT;
  const dx = p.x - g.lastX;
  const dz = p.z - g.lastZ;
  const dist = Math.sqrt(dx * dx + dz * dz);
  if (!g.initialized || dt <= 0 || dt > 0.5 || dist > 2.5) {
    g.initialized = true;
  } else {
    g.phase += (dist / strideLen) * Math.PI * 2;
    const speed = dist / dt;
    const target = Math.min(1, speed / 0.35);
    g.move += (target - g.move) * Math.min(1, dt * 8);
  }
  g.lastT = timeSec;
  g.lastX = p.x;
  g.lastZ = p.z;
  return { phase: g.phase, move: g.move };
}

function standIdle(rig: HumanRig, t: number, armForward = 0.06, elbow = 0.22): void {
  const breath = Math.sin(t * 1.7);
  setSpine(rig, 0.02 + breath * 0.01, Math.sin(t * 0.35) * 0.05);
  setHead(rig, 0.02, Math.sin(t * 0.45) * 0.18);
  setArm(rig, 'L', armForward, 0.08, elbow, 0.2);
  setArm(rig, 'R', armForward, 0.08, elbow, 0.2);
  setLeg(rig, 'L', -0.03, 0.06, -0.03, 0.03);
  setLeg(rig, 'R', 0.03, 0.04, -0.07, 0.03);
  curlHand(rig, 'L', 0.35);
  curlHand(rig, 'R', 0.35);
}

export function animateHumanRig(
  rig: HumanRig,
  pose: HumanPoseMode,
  phaseSec: number,
  customReach = 0
): void {
  resetAllBones(rig);
  const t = phaseSec;
  const hScale = rig.heightMeters / 1.75;
  const { hipsHeight, shinLength } = rig.dims;
  rig.modelRoot.position.y = rig.baseModelY;

  // ── Standing at the kettle grill: flipping skewers with right hand ──
  if (pose === 'tend_bbq') {
    rig.gait.initialized = false;
    const flip = Math.sin(t * 2.2);
    setSpine(rig, 0.16 + Math.sin(t * 1.7) * 0.01, Math.sin(t * 0.5) * 0.06);
    setHead(rig, 0.32, Math.sin(t * 0.6) * 0.12);
    setArm(rig, 'R', 0.42 + flip * 0.06, 0.06, 0.85 + flip * 0.15, 0.2, 0.15);
    setArm(rig, 'L', 0.25, 0.06, 1.2, 0.3, 0.2); // holds a plate
    setLeg(rig, 'L', -0.06, 0.08, -0.02, 0.05);
    setLeg(rig, 'R', 0.06, 0.06, -0.12, 0.05);
    curlHand(rig, 'R', 0.9);
    curlHand(rig, 'L', 0.5);
    return;
  }

  // ── Sitting on a camping chair / bench, eating & chatting ──
  if (pose === 'eat_sit') {
    rig.gait.initialized = false;
    const seatH = shinLength + 0.07 * hScale;
    rig.modelRoot.position.y = rig.baseModelY - (hipsHeight - seatH);
    const bite = Math.max(0, Math.sin(t * 0.9)) ** 3;
    setSpine(rig, 0.05, Math.sin(t * 0.4) * 0.12);
    setHead(rig, 0.05 + bite * 0.08, Math.sin(t * 0.55) * 0.25);
    setLeg(rig, 'L', -1.5, 1.5, 0, 0.08);
    setLeg(rig, 'R', -1.5, 1.42, 0.05, 0.06);
    setArm(rig, 'R', 0.55 + bite * 0.25, 0.1, 1.2 + bite * 0.8, 0.6, 0.15);
    setArm(rig, 'L', 0.42, 0.08, 1.2, 0.8, 0.2);
    curlHand(rig, 'R', 0.8);
    curlHand(rig, 'L', 0.4);
    return;
  }

  // ── Sitting on the picnic blanket: one leg out, one knee up ──
  if (pose === 'eat_sit_mat') {
    rig.gait.initialized = false;
    rig.modelRoot.position.y = rig.baseModelY - (hipsHeight - 0.09 * hScale);
    const sway = Math.sin(t * 0.8);
    setSpine(rig, -0.12, sway * 0.08);
    setHead(rig, 0.12, Math.sin(t * 0.5) * 0.3);
    setLeg(rig, 'L', -1.42, 0.08, 0.3, 0.12);
    setLeg(rig, 'R', -2.25, 1.7, 0.55, 0.1);
    // left arm props body up behind, right forearm rests on raised knee
    setArm(rig, 'L', -0.42, 0.28, 0.05, 0);
    setArm(rig, 'R', 0.85 + sway * 0.05, 0.12, 0.9, 0.6, 0.1);
    curlHand(rig, 'L', 0.15);
    curlHand(rig, 'R', 0.6);
    return;
  }

  // ── Bending down to pick things up ──
  if (pose === 'cleanup_reach') {
    rig.gait.initialized = false;
    const r = customReach > 0 ? customReach : 0.5 + 0.5 * Math.sin(t * 2.2);
    const reach = 0.35 + 0.65 * r;
    const knee = 0.75 * reach;
    rig.modelRoot.position.y = rig.baseModelY - shinLength * (1 - Math.cos(knee * 0.5)) * 1.6;
    setSpine(rig, 1.1 * reach, Math.sin(t * 1.3) * 0.06);
    setHead(rig, -0.15, 0);
    setLeg(rig, 'L', -0.38 * reach, knee, -0.38 * reach, 0.07);
    setLeg(rig, 'R', -0.3 * reach, knee * 0.9, -0.35 * reach, 0.07);
    setArm(rig, 'L', 0.35 * reach + Math.sin(t * 2.6) * 0.06, 0.12, 0.35, 0.4, 0.2);
    setArm(rig, 'R', 0.45 * reach + Math.sin(t * 2.6 + 1.3) * 0.06, 0.12, 0.3, 0.4, 0.2);
    curlHand(rig, 'L', 0.6);
    curlHand(rig, 'R', 0.6);
    return;
  }

  // ── Firefighter braced on a charged hose line ──
  if (pose === 'firefighter_hose') {
    rig.gait.initialized = false;
    const kick = Math.sin(t * 9.0) * 0.015;
    rig.modelRoot.position.y = rig.baseModelY - 0.07 * hScale;
    setSpine(rig, 0.22 + kick, -0.18);
    setHead(rig, -0.05, 0.12);
    setLeg(rig, 'L', -0.48, 0.55, -0.07, 0.1, 0.1);
    setLeg(rig, 'R', 0.38, 0.2, -0.55, 0.08, -0.25);
    setArm(rig, 'R', 0.45 + kick, 0.12, 0.95, 0.3, 0.12);
    setArm(rig, 'L', 0.7 + kick, 0.08, 0.75, 0.3, 0.22);
    curlHand(rig, 'R', 1.1);
    curlHand(rig, 'L', 1.1);
    return;
  }

  // ── Firefighter surveying the burnt area ──
  if (pose === 'inspect') {
    rig.gait.initialized = false;
    const look = Math.sin(t * 0.55);
    setSpine(rig, 0.05, look * 0.2);
    setHead(rig, 0.18 + Math.sin(t * 0.4) * 0.08, look * 0.45);
    setArm(rig, 'R', 0.3, 0.08, 0.6, 0.3, 0.1);
    setArm(rig, 'L', 0.05, 0.1, 0.25, 0.2);
    setLeg(rig, 'L', -0.08, 0.08, 0, 0.06);
    setLeg(rig, 'R', 0.08, 0.06, -0.14, 0.06);
    curlHand(rig, 'R', 1.0);
    curlHand(rig, 'L', 0.4);
    return;
  }

  // ── Seated in the SUV: upright, hands resting on the thighs ──
  if (pose === 'sit_car') {
    rig.gait.initialized = false;
    const seatH = shinLength + 0.07 * hScale;
    rig.modelRoot.position.y = rig.baseModelY - (hipsHeight - seatH);
    setSpine(rig, -0.06, Math.sin(t * 0.3) * 0.04);
    setHead(rig, 0.02, Math.sin(t * 0.4) * 0.15);
    setLeg(rig, 'L', -1.45, 1.32, 0.05, 0.06);
    setLeg(rig, 'R', -1.45, 1.28, 0.05, 0.06);
    setArm(rig, 'L', 0.38, 0.05, 0.95, 0.4, 0.1);
    setArm(rig, 'R', 0.38, 0.05, 0.95, 0.4, 0.1);
    curlHand(rig, 'L', 0.3);
    curlHand(rig, 'R', 0.3);
    return;
  }

  // ── Leaning over a table / car boot to pick up or set down an item ──
  if (pose === 'reach_table') {
    rig.gait.initialized = false;
    const r = customReach > 0 ? Math.min(1, customReach) : 0.5 + 0.5 * Math.sin(t * 2.0);
    setSpine(rig, 0.5 * r, 0);
    setHead(rig, 0.25 * r, 0);
    setLeg(rig, 'L', -0.06 * r, 0.12 * r, -0.06 * r, 0.05);
    setLeg(rig, 'R', 0.04 * r, 0.08 * r, -0.1 * r, 0.05);
    setArm(rig, 'L', 0.15 + 0.75 * r, 0.1, 0.35, 0.3, 0.15);
    setArm(rig, 'R', 0.15 + 0.85 * r, 0.1, 0.3, 0.3, 0.15);
    curlHand(rig, 'L', 0.5);
    curlHand(rig, 'R', 0.6);
    return;
  }

  // ── Locomotion: walk | carry_walk | play_tag (run) | firefighter_advance ──
  const isRun = pose === 'play_tag' || pose === 'firefighter_advance';
  const strideLen = (isRun ? 1.9 : 1.35) * hScale;
  const { phase, move } = advanceGait(rig, t, strideLen);

  if (move < 0.02) {
    // Standing still (destination reached / waiting)
    standIdle(rig, t);
    if (pose === 'carry_walk') {
      setArm(rig, 'L', 0.5, 0.1, 1.0, 0.2, 0.25);
      setArm(rig, 'R', 0.5, 0.1, 1.0, 0.2, 0.25);
      curlHand(rig, 'L', 1.0);
      curlHand(rig, 'R', 1.0);
    } else if (pose === 'carry_box') {
      setSpine(rig, -0.06, 0);
      setArm(rig, 'L', CARRY_BOX.forward, CARRY_BOX.abduct, CARRY_BOX.elbow, CARRY_BOX.twist);
      setArm(rig, 'R', CARRY_BOX.forward, CARRY_BOX.abduct, CARRY_BOX.elbow, CARRY_BOX.twist);
      curlHand(rig, 'L', 0.9);
      curlHand(rig, 'R', 0.9);
    } else if (pose === 'carry_side') {
      setSpine(rig, 0.02, 0, CARRY_SIDE.lean);
      setArm(rig, 'R', 0.0, CARRY_SIDE.abduct, 0.06, 0);
      curlHand(rig, 'R', 1.1);
    }
    return;
  }

  const sPh = Math.sin(phase);
  const legAmp = (isRun ? 0.68 : 0.4) * move;
  const kneePeak = (isRun ? 1.65 : 1.0) * move;
  const kneeStance = isRun ? 0.3 : 0.1;
  const lean = (isRun ? 0.2 : pose === 'carry_walk' ? -0.03 : 0.05) * move;

  const legSide = (side: Side, ph: number) => {
    const thigh = -legAmp * Math.sin(ph);
    const swing = Math.max(0, Math.cos(ph + 0.45));
    const knee = kneeStance * move + kneePeak * swing * swing;
    const foot = -(thigh + knee) * 0.85 + (isRun ? 0.1 : 0);
    setLeg(rig, side, thigh, knee, foot, 0.025);
  };
  legSide('L', phase);
  legSide('R', phase + Math.PI);

  // Pelvis: lowest at double-support, highest at mid-stance
  const legLen = hipsHeight * 0.95;
  const dip = legLen * (1 - Math.cos(legAmp * Math.abs(sPh)));
  const bounce = isRun ? Math.abs(Math.cos(phase)) * 0.05 * hScale * move : 0;
  rig.modelRoot.position.y =
    rig.baseModelY - dip - kneeStance * 0.04 * move + bounce;

  setSpine(rig, lean + Math.abs(Math.cos(phase)) * 0.02, sPh * 0.1 * move);
  setHead(rig, isRun ? -0.1 : 0.03, -sPh * 0.05 * move);

  if (pose === 'carry_box') {
    // Heavy box held in front by its side handles, body leaning back slightly
    const bob = Math.cos(phase * 2) * 0.025;
    setSpine(rig, -0.06 * move + Math.abs(Math.cos(phase)) * 0.015, sPh * 0.05 * move);
    setArm(rig, 'L', CARRY_BOX.forward + bob, CARRY_BOX.abduct, CARRY_BOX.elbow, CARRY_BOX.twist);
    setArm(rig, 'R', CARRY_BOX.forward + bob, CARRY_BOX.abduct, CARRY_BOX.elbow, CARRY_BOX.twist);
    curlHand(rig, 'L', 0.9);
    curlHand(rig, 'R', 0.9);
  } else if (pose === 'carry_side') {
    // Load hangs from the right hand by its handle; free arm swings, torso counter-leans
    setSpine(rig, lean + Math.abs(Math.cos(phase)) * 0.02, sPh * 0.08 * move, CARRY_SIDE.lean);
    setArm(rig, 'R', sPh * 0.05 * move, CARRY_SIDE.abduct, 0.06, 0);
    const armAmp = 0.32 * move;
    setArm(rig, 'L', -armAmp * sPh + 0.04, 0.12, 0.25 + Math.max(0, -sPh) * 0.25, 0.25);
    curlHand(rig, 'R', 1.1);
    curlHand(rig, 'L', 0.4);
  } else if (pose === 'carry_walk') {
    const bob = Math.cos(phase * 2) * 0.03;
    setArm(rig, 'L', 0.5 + bob, 0.1, 1.0, 0.2, 0.25);
    setArm(rig, 'R', 0.5 + bob, 0.1, 1.0, 0.2, 0.25);
    curlHand(rig, 'L', 1.0);
    curlHand(rig, 'R', 1.0);
  } else if (pose === 'firefighter_advance') {
    setArm(rig, 'R', 0.7, 0.1, 0.95, 0.3, 0.3);
    setArm(rig, 'L', -0.45 * sPh * move + 0.1, 0.1, 1.3, 0.3);
    curlHand(rig, 'R', 1.1);
    curlHand(rig, 'L', 0.8);
  } else {
    const armAmp = (isRun ? 0.45 : 0.3) * move;
    const elbowBase = isRun ? 1.2 : 0.25;
    setArm(rig, 'L', -armAmp * sPh + 0.04, 0.09, elbowBase + Math.max(0, -sPh) * (isRun ? 0.2 : 0.25), 0.25);
    setArm(rig, 'R', armAmp * sPh + 0.04, 0.09, elbowBase + Math.max(0, sPh) * (isRun ? 0.2 : 0.25), 0.25);
    curlHand(rig, 'L', isRun ? 1.0 : 0.4);
    curlHand(rig, 'R', isRun ? 1.0 : 0.4);
  }
}

/** World-space point midway between both hands (for carried props). */
export function getHandsMidpoint(rig: HumanRig, out: Vector3): Vector3 {
  rig.root.updateMatrixWorld(true);
  const a = rig.handMountL.getWorldPosition(new Vector3());
  rig.handMountR.getWorldPosition(out);
  return out.add(a).multiplyScalar(0.5);
}

/** World-space point on the character's upper back (for backpacks). */
export function getBackPoint(rig: HumanRig, out: Vector3, backOffset = 0.16): Vector3 {
  rig.root.updateMatrixWorld(true);
  rig.backMount.getWorldPosition(out);
  const fwd = new Vector3(0, 0, 1).applyQuaternion(rig.root.quaternion);
  return out.addScaledVector(fwd, -backOffset * (rig.heightMeters / 1.75));
}

export interface PoseSpec {
  pose: HumanPoseMode;
  reach?: number;
}

/**
 * Cross-fade between two poses (w = 0 -> a, w = 1 -> b). Used for sitting
 * down / standing up, getting in and out of the car and bending to pick
 * things up, so characters never snap between poses.
 */
export function animateHumanRigBlend(
  rig: HumanRig,
  a: PoseSpec,
  b: PoseSpec,
  w: number,
  phaseSec: number
): void {
  if (w <= 0.001) {
    animateHumanRig(rig, a.pose, phaseSec, a.reach ?? 0);
    return;
  }
  if (w >= 0.999) {
    animateHumanRig(rig, b.pose, phaseSec, b.reach ?? 0);
    return;
  }
  const g = rig.gait;
  const g0 = { ...g };
  animateHumanRig(rig, a.pose, phaseSec, a.reach ?? 0);
  const gA = { ...g };
  const yA = rig.modelRoot.position.y;
  const list = rig.boneList;
  for (let i = 0; i < list.length; i++) rig.blendBuf[i].copy(list[i].bone.quaternion);
  Object.assign(g, g0);
  animateHumanRig(rig, b.pose, phaseSec, b.reach ?? 0);
  // keep the locomotion side's gait bookkeeping (distance-driven stride)
  if (LOCOMOTION_POSES.has(a.pose) && !LOCOMOTION_POSES.has(b.pose)) Object.assign(g, gA);
  for (let i = 0; i < list.length; i++) {
    const q = list[i].bone.quaternion;
    q.copy(rig.blendBuf[i].slerp(q, w));
  }
  rig.modelRoot.position.y = yA + (rig.modelRoot.position.y - yA) * w;
}

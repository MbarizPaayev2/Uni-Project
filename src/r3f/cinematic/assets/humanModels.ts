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
  | 'idle_watch'
  | 'cleanup_reach'
  | 'carry_walk'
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
  nozzleHoseSocket?: Object3D;
  nozzleTipSocket?: Object3D;
  nozzleTipLocal: Vector3;
  heightMeters: number;
  baseModelY: number;
  /** Roll (rad) needed to lower upperarm from rest pose to natural side-hanging (-Y). */
  armDropRad: number;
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
      // Soft pink jacket & denim jeans matching reference sheet
      Green: '#b56576',
      Gold: '#385578',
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
  headBone: Object3D | undefined,
  lowerArmRBone: Object3D | undefined,
  hasBuiltInHelmetScba: boolean
): { nozzleHoseSocket?: Object3D; nozzleTipSocket?: Object3D } {
  const boneWorldScale = new Vector3(1, 1, 1);
  let nozzleHoseSocket: Object3D | undefined;
  let nozzleTipSocket: Object3D | undefined;

  if (chestBone && !hasBuiltInHelmetScba) {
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

  if (headBone && !hasBuiltInHelmetScba) {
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

    // Orient nozzle coaxial with forearm rest axis so it aims cleanly forward regardless of A-pose/T-pose
    const forearmDir = new Vector3(-1, 0, 0);
    if (lowerArmRBone) {
      const pElbow = new Vector3();
      const pHand = new Vector3();
      lowerArmRBone.getWorldPosition(pElbow);
      handRBone.getWorldPosition(pHand);
      const d = pHand.sub(pElbow);
      if (d.lengthSq() > 1e-5) forearmDir.copy(d.normalize());
    }

    const nozzleAim = new Group();
    nozzleAim.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), forearmDir);

    const grip = new Mesh(new CylinderGeometry(0.024, 0.028, 0.2, 10), rubberMat);
    grip.position.set(0, 0.09, 0);

    const barrel = new Mesh(new CylinderGeometry(0.032, 0.02, 0.18, 12), brassMat);
    barrel.position.set(0, 0.25, 0);

    nozzleHoseSocket = new Object3D();
    nozzleHoseSocket.name = 'nozzle-hose-socket';
    nozzleHoseSocket.position.set(0, -0.02, 0);

    nozzleTipSocket = new Object3D();
    nozzleTipSocket.name = 'nozzle-tip-socket';
    nozzleTipSocket.position.set(0, 0.35, 0);

    nozzleAim.add(grip, barrel, nozzleHoseSocket, nozzleTipSocket);
    nozzleGroup.add(nozzleAim);
    handRBone.add(nozzleGroup);
  }
  return { nozzleHoseSocket, nozzleTipSocket };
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
          if (role === 'firefighter' && std.name.startsWith('Worker_Vest')) {
            std.emissive = new Color('#9ec418');
            std.emissiveIntensity = 0.25;
          }
        }
      });
    });
  }

  // Canonical bone name lookup supporting both Quaternius and MPFB2 game_engine skeletons
  const MPFB_TO_CANONICAL: Record<string, string> = {
    pelvis: 'Hips',
    spine_01: 'Abdomen',
    spine_02: 'Chest',
    neck_01: 'Neck',
    head: 'Head',
    upperarm_l: 'UpperArmL',
    lowerarm_l: 'LowerArmL',
    hand_l: 'HandL',
    upperarm_r: 'UpperArmR',
    lowerarm_r: 'LowerArmR',
    hand_r: 'HandR',
    thigh_l: 'UpperLegL',
    calf_l: 'LowerLegL',
    foot_l: 'FootL',
    thigh_r: 'UpperLegR',
    calf_r: 'LowerLegR',
    foot_r: 'FootR',
  };

  // Bind every skeletal joint cleanly with world-rest inverse basis
  const bones: Record<string, BoneBindData> = {};
  model.traverse((obj) => {
    if ((obj as { isBone?: boolean }).isBone && obj.name) {
      const worldQ = new Quaternion();
      obj.getWorldQuaternion(worldQ);
      const bindData: BoneBindData = {
        bone: obj,
        restQuat: obj.quaternion.clone(),
        restPos: obj.position.clone(),
        worldRestQuat: worldQ,
        invWorldRestQuat: worldQ.clone().invert(),
      };
      bones[obj.name] = bindData;
      const canonical = MPFB_TO_CANONICAL[obj.name];
      if (canonical && !bones[canonical]) {
        bones[canonical] = bindData;
      }
    }
  });

  // Measure actual rest-pose upper-arm angle from downward (-Y) to calibrate A-pose vs T-pose drop
  let armDropRad = 1.44;
  if (bones.UpperArmR && bones.LowerArmR) {
    const pUp = new Vector3();
    const pLo = new Vector3();
    bones.UpperArmR.bone.getWorldPosition(pUp);
    bones.LowerArmR.bone.getWorldPosition(pLo);
    const armVec = pLo.sub(pUp);
    if (armVec.lengthSq() > 1e-5) {
      const angleFromDown = Math.atan2(Math.abs(armVec.x), Math.max(0.001, -armVec.y));
      armDropRad = Math.max(0.15, angleFromDown - 0.11);
    }
  }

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

  const hasBuiltInGear = Boolean(
    model.getObjectByName('FF_Helmet') || model.getObjectByName('FF_SCBABackplate')
  );

  let nozzleSockets: { nozzleHoseSocket?: Object3D; nozzleTipSocket?: Object3D } = {};
  if (role === 'firefighter') {
    nozzleSockets = attachFirefighterGear(
      bones.Chest?.bone,
      bones.HandR?.bone,
      bones.Head?.bone,
      bones.LowerArmR?.bone,
      hasBuiltInGear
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
    nozzleHoseSocket: nozzleSockets.nozzleHoseSocket,
    nozzleTipSocket: nozzleSockets.nozzleTipSocket,
    nozzleTipLocal: new Vector3(0, 1.02 * (cfg.height / 1.8), 0.55),
    heightMeters: cfg.height,
    baseModelY,
    armDropRad,
  };
}

export interface LoadedHumanRoster {
  father: HumanRig;
  mother: HumanRig;
  son: HumanRig;
  daughter: HumanRig;
  firefighters: HumanRig[];
}

export interface LoadedFamilyRoster {
  father: HumanRig;
  mother: HumanRig;
  son: HumanRig;
  daughter: HumanRig;
}

export async function loadFamilyCharacterRigs(): Promise<LoadedFamilyRoster | null> {
  const [f, m, s, d] = await Promise.all([
    loadCinematicGLTF(ROLE_CONFIG.father.url),
    loadCinematicGLTF(ROLE_CONFIG.mother.url),
    loadCinematicGLTF(ROLE_CONFIG.son.url),
    loadCinematicGLTF(ROLE_CONFIG.daughter.url),
  ]);
  if (!f || !m || !s || !d) return null;
  return {
    father: buildCharacterRigFromGLTF('father', f),
    mother: buildCharacterRigFromGLTF('mother', m),
    son: buildCharacterRigFromGLTF('son', s),
    daughter: buildCharacterRigFromGLTF('daughter', d),
  };
}

export async function loadFirefighterRigs(): Promise<HumanRig[] | null> {
  const ff = await loadCinematicGLTF(ROLE_CONFIG.firefighter.url);
  if (!ff) return null;
  return [
    buildCharacterRigFromGLTF('firefighter', ff),
    buildCharacterRigFromGLTF('firefighter', ff),
    buildCharacterRigFromGLTF('firefighter', ff),
  ];
}

export async function loadAllCharacterRigs(): Promise<LoadedHumanRoster | null> {
  const [family, firefighters] = await Promise.all([
    loadFamilyCharacterRigs(),
    loadFirefighterRigs(),
  ]);
  if (!family || !firefighters) return null;
  return { ...family, firefighters };
}

export function animateHumanRig(
  rig: HumanRig,
  pose: HumanPoseMode,
  phaseSec: number,
  customReach = 0,
  gaitBlend = 1,
  rawPhaseRad = false
): void {
  resetAllBones(rig);
  const b = rig.bones;
  const hScale = rig.heightMeters / 1.75;
  rig.modelRoot.position.y = rig.baseModelY;

  // Natural lowered resting arm angle calibrated to each skeleton's bind A/T-pose
  const ARM_DROP = rig.armDropRad;

  if (pose === 'tend_bbq') {
    const breath = Math.sin(phaseSec * 1.8);
    const flip = Math.sin(phaseSec * 2.4);
    applyBoneWorldDelta(b.Abdomen, 0.08 + breath * 0.02, 0, 0);
    applyBoneWorldDelta(b.Chest, 0.08, Math.sin(phaseSec * 0.7) * 0.08, 0);
    applyBoneWorldDelta(b.Neck, 0.12, Math.sin(phaseSec * 0.9) * 0.14, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.68 + flip * 0.12, 0.15, ARM_DROP);
    applyBoneWorldDelta(b.LowerArmR, -0.78 + flip * 0.16, 0, 0);
    applyBoneWorldDelta(b.UpperArmL, -0.32, -0.12, -ARM_DROP);
    applyBoneWorldDelta(b.LowerArmL, -0.45, 0, 0);
    // Subtle weight shift stance
    applyBoneWorldDelta(b.UpperLegL, -0.06, 0.04, 0.04);
    applyBoneWorldDelta(b.LowerLegL, 0.1, 0, 0);
    applyBoneWorldDelta(b.UpperLegR, 0.05, -0.04, -0.04);
    applyBoneWorldDelta(b.LowerLegR, 0.04, 0, 0);
    return;
  }

  if (pose === 'eat_sit') {
    // Seated comfortably on wooden bench/chair (pelvis lowered ~0.44m from standing)
    rig.modelRoot.position.y = rig.baseModelY - 0.44 * hScale;
    const chat = Math.sin(phaseSec * 1.4);
    applyBoneWorldDelta(b.Abdomen, -0.04, chat * 0.06, 0);
    applyBoneWorldDelta(b.Chest, 0.04, Math.sin(phaseSec * 0.9) * 0.1, 0);
    applyBoneWorldDelta(b.Neck, 0.08, Math.sin(phaseSec * 0.8) * 0.16, 0);
    applyBoneWorldDelta(b.UpperLegL, -1.42, 0.12, 0.04);
    applyBoneWorldDelta(b.UpperLegR, -1.42, -0.12, -0.04);
    applyBoneWorldDelta(b.LowerLegL, 1.48, 0, 0);
    applyBoneWorldDelta(b.LowerLegR, 1.48, 0, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.48 + Math.sin(phaseSec * 2.1) * 0.1, 0.14, ARM_DROP - 0.04);
    applyBoneWorldDelta(b.LowerArmR, -0.92 + Math.sin(phaseSec * 2.1) * 0.14, 0, 0);
    applyBoneWorldDelta(b.UpperArmL, -0.35, -0.14, -ARM_DROP + 0.04);
    applyBoneWorldDelta(b.LowerArmL, -0.75, 0, 0);
    return;
  }

  if (pose === 'eat_sit_mat') {
    // Low seated posture on checkered picnic blanket
    rig.modelRoot.position.y = rig.baseModelY - 0.68 * hScale;
    applyBoneWorldDelta(b.Abdomen, 0.06, Math.sin(phaseSec * 1.2) * 0.07, 0);
    applyBoneWorldDelta(b.Neck, 0.1, Math.sin(phaseSec * 1.1) * 0.18, 0);
    applyBoneWorldDelta(b.UpperLegL, -1.35, 0.42, 0.15);
    applyBoneWorldDelta(b.UpperLegR, -1.35, -0.42, -0.15);
    applyBoneWorldDelta(b.LowerLegL, 1.85, 0, 0);
    applyBoneWorldDelta(b.LowerLegR, 1.85, 0, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.46 + Math.sin(phaseSec * 2.3) * 0.1, 0.14, ARM_DROP - 0.04);
    applyBoneWorldDelta(b.LowerArmR, -0.78, 0, 0);
    applyBoneWorldDelta(b.UpperArmL, -0.32, -0.14, -ARM_DROP + 0.04);
    applyBoneWorldDelta(b.LowerArmL, -0.58, 0, 0);
    return;
  }

  if (pose === 'cleanup_reach') {
    const reachAmt = customReach > 0 ? customReach : 0.5 + 0.5 * Math.sin(phaseSec * 3.0);
    rig.modelRoot.position.y = rig.baseModelY - 0.09 * reachAmt * hScale;
    applyBoneWorldDelta(b.Abdomen, 0.34 * reachAmt + 0.14, Math.sin(phaseSec * 1.6) * 0.08, 0);
    applyBoneWorldDelta(b.Chest, 0.26 * reachAmt + 0.08, 0, 0);
    applyBoneWorldDelta(b.Neck, 0.24, 0, 0);
    applyBoneWorldDelta(b.UpperLegL, -0.38 * reachAmt, 0.06, 0.04);
    applyBoneWorldDelta(b.LowerLegL, 0.62 * reachAmt, 0, 0);
    applyBoneWorldDelta(b.UpperLegR, -0.3 * reachAmt, -0.06, -0.04);
    applyBoneWorldDelta(b.LowerLegR, 0.5 * reachAmt, 0, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.54 * reachAmt - 0.14, 0.18, ARM_DROP + 0.04);
    applyBoneWorldDelta(b.LowerArmR, -0.42, 0, 0);
    applyBoneWorldDelta(b.UpperArmL, -0.48 * reachAmt - 0.12, -0.18, -ARM_DROP - 0.04);
    applyBoneWorldDelta(b.LowerArmL, -0.42, 0, 0);
    return;
  }

  if (pose === 'firefighter_hose') {
    const brace = Math.sin(phaseSec * 4.5) * 0.025;
    rig.modelRoot.position.y = rig.baseModelY - 0.11 * hScale;
    applyBoneWorldDelta(b.Abdomen, 0.16 + brace, 0.08, 0);
    applyBoneWorldDelta(b.Chest, 0.14, -0.1, 0);
    applyBoneWorldDelta(b.Neck, -0.12, 0.04, 0);
    applyBoneWorldDelta(b.UpperLegL, -0.46, 0.12, 0.08);
    applyBoneWorldDelta(b.LowerLegL, 0.72, 0, 0);
    applyBoneWorldDelta(b.FootL, -0.22, 0, 0);
    applyBoneWorldDelta(b.UpperLegR, 0.32, -0.12, -0.08);
    applyBoneWorldDelta(b.LowerLegR, 0.24, 0, 0);
    // Two-handed braced nozzle grip aiming forward toward flames
    applyBoneWorldDelta(b.UpperArmR, -1.02 + brace, 0.26, ARM_DROP + 0.02);
    applyBoneWorldDelta(b.LowerArmR, -0.62, 0, 0);
    applyBoneWorldDelta(b.UpperArmL, -0.96, -0.26, -ARM_DROP - 0.02);
    applyBoneWorldDelta(b.LowerArmL, -0.78, 0, 0);
    return;
  }

  if (pose === 'idle_watch') {
    const breath = Math.sin(phaseSec * 1.5);
    const lookYaw = Math.sin(phaseSec * 0.72) * 0.24;
    const lookPitch = 0.04 + Math.sin(phaseSec * 0.45) * 0.06;
    applyBoneWorldDelta(b.Abdomen, 0.03 + breath * 0.014, lookYaw * 0.16, 0);
    applyBoneWorldDelta(b.Chest, 0.04, lookYaw * 0.24, 0);
    applyBoneWorldDelta(b.Neck, lookPitch, lookYaw * 0.48, 0);
    applyBoneWorldDelta(b.UpperArmL, -0.08, -0.06, -ARM_DROP + 0.04);
    applyBoneWorldDelta(b.LowerArmL, -0.22, 0, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.1, 0.06, ARM_DROP - 0.04);
    applyBoneWorldDelta(b.LowerArmR, -0.26, 0, 0);
    applyBoneWorldDelta(b.UpperLegL, -0.03, 0.03, 0.03);
    applyBoneWorldDelta(b.LowerLegL, 0.06, 0, 0);
    applyBoneWorldDelta(b.UpperLegR, 0.03, -0.03, -0.03);
    applyBoneWorldDelta(b.LowerLegR, 0.04, 0, 0);
    return;
  }

  if (pose === 'inspect') {
    const breath = Math.sin(phaseSec * 1.4);
    const lookYaw = Math.sin(phaseSec * 0.65) * 0.34;
    const lookPitch = -0.06 + Math.sin(phaseSec * 0.42) * 0.08;
    applyBoneWorldDelta(b.Abdomen, 0.04 + breath * 0.015, lookYaw * 0.18, 0);
    applyBoneWorldDelta(b.Chest, 0.04, lookYaw * 0.28, 0);
    applyBoneWorldDelta(b.Neck, lookPitch, lookYaw * 0.55, 0);
    // Relaxed aftermath survey: left arm lowered, right arm holding lowered nozzle/radio
    applyBoneWorldDelta(b.UpperArmL, -0.1, -0.08, -ARM_DROP + 0.04);
    applyBoneWorldDelta(b.LowerArmL, -0.28, 0, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.24, 0.1, ARM_DROP - 0.04);
    applyBoneWorldDelta(b.LowerArmR, -0.42, 0, 0);
    applyBoneWorldDelta(b.UpperLegL, -0.04, 0.03, 0.03);
    applyBoneWorldDelta(b.LowerLegL, 0.08, 0, 0);
    applyBoneWorldDelta(b.UpperLegR, 0.04, -0.03, -0.03);
    applyBoneWorldDelta(b.LowerLegR, 0.05, 0, 0);
    return;
  }

  // Bipedal Stride: walk | carry_walk | play_tag | firefighter_advance
  const isRun = pose === 'play_tag' || pose === 'firefighter_advance';
  const g = Math.max(0, Math.min(1, gaitBlend));
  const fallbackFreq = isRun ? 5.6 : 3.8;
  const angle = rawPhaseRad ? phaseSec : phaseSec * fallbackFreq;
  const amp =
    pose === 'firefighter_advance'
      ? 0.48
      : pose === 'play_tag'
      ? 0.45
      : pose === 'carry_walk'
      ? 0.32
      : 0.36;
  const s = Math.sin(angle) * g;
  const c = Math.cos(angle) * g;
  const sOpp = -s;
  const cOpp = -c;

  // Vertical gait bob grounded cleanly & scaled by active locomotion blend
  rig.modelRoot.position.y =
    rig.baseModelY +
    (Math.abs(c) * (isRun ? 0.032 : 0.018) - (isRun ? 0.022 : 0.008)) * g * hScale;
  applyBoneWorldDelta(
    b.Abdomen,
    (isRun ? 0.12 : 0.04) * g + 0.02 * (1 - g),
    s * 0.038,
    0
  );
  applyBoneWorldDelta(
    b.Chest,
    (isRun ? 0.1 : 0.035) * g + 0.02 * (1 - g),
    -s * 0.055,
    0
  );
  applyBoneWorldDelta(
    b.Neck,
    (isRun ? -0.06 : 0.02) * g,
    Math.sin(angle * 0.25) * 0.06 * g,
    0
  );

  // Opposite thigh / swing-phase knee flexion / ankle heel-strike & toe-off
  applyBoneWorldDelta(b.UpperLegL, s * amp, 0, 0.03);
  applyBoneWorldDelta(b.UpperLegR, sOpp * amp, 0, -0.03);
  applyBoneWorldDelta(
    b.LowerLegL,
    Math.max(
      0.05,
      (Math.max(0, -s) * amp * 1.18 + Math.max(0, c) * (isRun ? 0.24 : 0.14)) * g +
        (isRun ? 0.16 : 0.06) * g
    ),
    0,
    0
  );
  applyBoneWorldDelta(
    b.LowerLegR,
    Math.max(
      0.05,
      (Math.max(0, -sOpp) * amp * 1.18 + Math.max(0, cOpp) * (isRun ? 0.24 : 0.14)) * g +
        (isRun ? 0.16 : 0.06) * g
    ),
    0,
    0
  );
  applyBoneWorldDelta(b.FootL, s * 0.13 + c * 0.05, 0, 0);
  applyBoneWorldDelta(b.FootR, sOpp * 0.13 + cOpp * 0.05, 0, 0);

  if (pose === 'carry_walk') {
    // Left arm swings naturally while right arm holds carried cooler/basket clear of thigh
    applyBoneWorldDelta(b.UpperArmL, sOpp * amp * 0.58, -0.04, -ARM_DROP + 0.02);
    applyBoneWorldDelta(b.LowerArmL, -0.24 - 0.06 * g, 0, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.05 + s * 0.04, 0.04, ARM_DROP - 0.06);
    applyBoneWorldDelta(b.LowerArmR, -0.08, 0, 0);
  } else if (pose === 'firefighter_advance') {
    // Carrying charged attack nozzle in right arm while jogging purposefully
    applyBoneWorldDelta(b.UpperArmL, sOpp * amp * 0.72, -0.06, -ARM_DROP);
    applyBoneWorldDelta(b.LowerArmL, -0.78 * g - 0.25 * (1 - g), 0, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.78 + s * 0.1, 0.14, ARM_DROP);
    applyBoneWorldDelta(b.LowerArmR, -0.78, 0, 0);
  } else {
    applyBoneWorldDelta(b.UpperArmL, sOpp * amp * 0.78, -0.04, -ARM_DROP + 0.02);
    applyBoneWorldDelta(b.UpperArmR, s * amp * 0.78, 0.04, ARM_DROP - 0.02);
    applyBoneWorldDelta(b.LowerArmL, isRun ? -0.78 * g - 0.22 : -0.24 - 0.12 * g, 0, 0);
    applyBoneWorldDelta(b.LowerArmR, isRun ? -0.78 * g - 0.22 : -0.24 - 0.12 * g, 0, 0);
  }
}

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
  DoubleSide,
  Euler,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  SkinnedMesh,
  SphereGeometry,
  Vector3,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cloneIsolatedGLTF, loadCinematicGLTF } from './assetLoader';
import { createEmblemMaterial } from './fhnEmblem';

export type HumanRole = 'father' | 'mother' | 'son' | 'daughter' | 'firefighter';

export type HumanPoseMode =
  | 'tend_bbq'
  | 'eat_sit'
  | 'eat_sit_mat'
  | 'play_tag'
  | 'idle_watch'
  | 'cleanup_reach'
  | 'carry_walk'
  | 'carry_both'
  | 'walk'
  | 'car_sit'
  | 'car_drive'
  | 'duck'
  | 'kneel'
  | 'kneel_low'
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
  /** How far the body sinks when one knee rests on the ground. */
  kneelDrop: number;
  /** …and when sitting back on both heels. */
  kneelLowDrop: number;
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

/** FHN shoulder patches: curved cloth badges on the outside of both upper arms. */
function attachShoulderPatches(
  model: Object3D,
  arms: Array<[upper: Object3D | undefined, lower: Object3D | undefined, side: number]>
): void {
  const sleeves: SkinnedMesh[] = [];
  model.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh && /Jacket/.test(o.name)) sleeves.push(o as SkinnedMesh);
  });
  const mat = createEmblemMaterial();
  mat.side = DoubleSide;
  for (const [upper, lower, side] of arms) {
    if (!upper || !lower) continue;
    const a = upper.getWorldPosition(new Vector3());
    const axis = lower.getWorldPosition(new Vector3()).sub(a);
    const len = axis.length();
    axis.divideScalar(len);
    // Rest pose holds the arms out: their upper side faces outward once they hang down
    const out = new Vector3(side * 0.5, 1, 0);
    out.addScaledVector(axis, -out.dot(axis)).normalize();
    const across = new Vector3().crossVectors(axis, out);
    const centre = a.clone().addScaledVector(axis, len * 0.42);

    // How far the cloth stands off the bone here
    let radius = 0.05;
    const p = new Vector3();
    for (const mesh of sleeves) {
      const n = mesh.geometry.getAttribute('position').count;
      for (let i = 0; i < n; i++) {
        mesh.localToWorld(mesh.getVertexPosition(i, p)).sub(centre);
        if (Math.abs(p.dot(axis)) > 0.06 || Math.abs(p.dot(across)) > 0.05) continue;
        const r = p.dot(out);
        if (r > radius && r < 0.14) radius = r;
      }
    }
    const size = 0.105;
    const arc = size / radius;
    const geo = new CylinderGeometry(radius + 0.004, radius + 0.004, size, 10, 1, true, -arc / 2, arc);
    const patch = new Mesh(geo, mat);
    patch.name = 'fhn-shoulder-patch';
    const up = axis.clone().negate();
    const world = new Matrix4().makeBasis(new Vector3().crossVectors(up, out), up, out).setPosition(centre);
    world.premultiply(new Matrix4().copy(upper.matrixWorld).invert());
    world.decompose(patch.position, patch.quaternion, patch.scale);
    upper.add(patch);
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

  let kneelDrop = (cfg.height / 1.75) * 0.47;
  let kneelLowDrop = (cfg.height / 1.75) * 0.64;
  if (bones.Hips && bones.UpperLegR && bones.LowerLegR) {
    const hip = bones.UpperLegR.bone.getWorldPosition(new Vector3());
    const knee = bones.LowerLegR.bone.getWorldPosition(new Vector3());
    kneelDrop = Math.max(0.1, hip.y - hip.distanceTo(knee) - 0.06);
    kneelLowDrop = Math.max(0.1, hip.y - hip.distanceTo(knee) * Math.cos(1.0) - 0.07);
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
    root.updateMatrixWorld(true);
    attachShoulderPatches(model, [
      [bones.UpperArmL?.bone, bones.LowerArmL?.bone, 1],
      [bones.UpperArmR?.bone, bones.LowerArmR?.bone, -1],
    ]);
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
    kneelDrop,
    kneelLowDrop,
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

/** The same adult body in other working clothes: shirt, trousers. */
export async function loadWorkerRigs(
  outfits: ReadonlyArray<{ shirt: string; trousers: string }>
): Promise<HumanRig[] | null> {
  const body = await loadCinematicGLTF(ROLE_CONFIG.father.url);
  if (!body) return null;
  return outfits.map(({ shirt, trousers }) => {
    const rig = buildCharacterRigFromGLTF('father', body);
    rig.root.traverse((o) => {
      const mat = (o as Mesh).material as MeshStandardMaterial | undefined;
      const colour = mat?.name === 'father_JacketMat' ? shirt : mat?.name === 'father_PantsMat' ? trousers : null;
      if (!mat || !colour) return;
      // the colour is baked into the cloth's texture; the weave stays in the normal map
      mat.map = null;
      mat.color.set(colour);
    });
    return rig;
  });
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

  if (pose === 'car_sit' || pose === 'car_drive') {
    // Upright car seat: thighs on the cushion, feet forward on the floor
    rig.modelRoot.position.y = rig.baseModelY - 0.44 * hScale;
    const look = pose === 'car_drive' ? 0.06 : 0.22;
    applyBoneWorldDelta(b.Abdomen, -0.12, 0, 0);
    applyBoneWorldDelta(b.Chest, 0.02, Math.sin(phaseSec * 0.6) * look * 0.2, 0);
    applyBoneWorldDelta(b.Neck, 0.08, Math.sin(phaseSec * 0.7) * look, 0);
    applyBoneWorldDelta(b.UpperLegL, -1.5, 0.08, 0.03);
    applyBoneWorldDelta(b.UpperLegR, -1.5, -0.08, -0.03);
    applyBoneWorldDelta(b.LowerLegL, 1.18, 0, 0);
    applyBoneWorldDelta(b.LowerLegR, 1.18, 0, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.42, 0.1, ARM_DROP);
    applyBoneWorldDelta(b.LowerArmR, -0.85, 0, 0);
    applyBoneWorldDelta(b.UpperArmL, -0.42, -0.1, -ARM_DROP);
    applyBoneWorldDelta(b.LowerArmL, -0.85, 0, 0);
    return;
  }

  if (pose === 'duck') {
    // Half-risen, head lowered under the door frame
    rig.modelRoot.position.y = rig.baseModelY - 0.2 * hScale;
    applyBoneWorldDelta(b.Abdomen, 0.42, 0, 0);
    applyBoneWorldDelta(b.Chest, 0.16, 0, 0);
    applyBoneWorldDelta(b.Neck, 0.06, 0, 0);
    applyBoneWorldDelta(b.UpperLegL, -0.98, 0.05, 0.03);
    applyBoneWorldDelta(b.LowerLegL, 1.3, 0, 0);
    applyBoneWorldDelta(b.FootL, -0.3, 0, 0);
    applyBoneWorldDelta(b.UpperLegR, -0.72, -0.05, -0.03);
    applyBoneWorldDelta(b.LowerLegR, 1.24, 0, 0);
    applyBoneWorldDelta(b.FootR, -0.42, 0, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.2, 0.06, ARM_DROP - 0.02);
    applyBoneWorldDelta(b.LowerArmR, -0.5, 0, 0);
    applyBoneWorldDelta(b.UpperArmL, -0.2, -0.06, -ARM_DROP + 0.02);
    applyBoneWorldDelta(b.LowerArmL, -0.5, 0, 0);
    return;
  }

  if (pose === 'kneel') {
    // Right knee on the ground, left foot planted in front
    rig.modelRoot.position.y = rig.baseModelY - rig.kneelDrop;
    const breath = Math.sin(phaseSec * 1.7) * 0.015;
    applyBoneWorldDelta(b.Abdomen, 0.16 + breath, 0, 0);
    applyBoneWorldDelta(b.Chest, 0.1, 0, 0);
    applyBoneWorldDelta(b.Neck, 0.22, 0, 0);
    applyBoneWorldDelta(b.UpperLegL, -1.42, 0.16, 0.06);
    applyBoneWorldDelta(b.LowerLegL, 1.5, 0, 0);
    applyBoneWorldDelta(b.UpperLegR, 0.02, -0.06, -0.04);
    applyBoneWorldDelta(b.LowerLegR, 1.58, 0, 0);
    applyBoneWorldDelta(b.FootR, 0.75, 0, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.5, 0.1, ARM_DROP);
    applyBoneWorldDelta(b.LowerArmR, -0.6, 0, 0);
    applyBoneWorldDelta(b.UpperArmL, -0.5, -0.1, -ARM_DROP);
    applyBoneWorldDelta(b.LowerArmL, -0.6, 0, 0);
    return;
  }

  if (pose === 'kneel_low') {
    // Both knees down, sitting back towards the heels
    rig.modelRoot.position.y = rig.baseModelY - rig.kneelLowDrop;
    applyBoneWorldDelta(b.Abdomen, 0.06 + Math.sin(phaseSec * 1.7) * 0.015, 0, 0);
    applyBoneWorldDelta(b.Chest, 0.05, 0, 0);
    applyBoneWorldDelta(b.Neck, 0.12, 0, 0);
    applyBoneWorldDelta(b.UpperLegL, -1.0, 0.14, 0.06);
    applyBoneWorldDelta(b.UpperLegR, -1.0, -0.14, -0.06);
    applyBoneWorldDelta(b.LowerLegL, 2.5, 0, 0);
    applyBoneWorldDelta(b.LowerLegR, 2.5, 0, 0);
    applyBoneWorldDelta(b.FootL, 0.9, 0, 0);
    applyBoneWorldDelta(b.FootR, 0.9, 0, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.5, 0.1, ARM_DROP);
    applyBoneWorldDelta(b.LowerArmR, -0.6, 0, 0);
    applyBoneWorldDelta(b.UpperArmL, -0.5, -0.1, -ARM_DROP);
    applyBoneWorldDelta(b.LowerArmL, -0.6, 0, 0);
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
      : pose === 'carry_walk' || pose === 'carry_both'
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
  } else if (pose === 'carry_both') {
    applyBoneWorldDelta(b.UpperArmL, -0.05 - s * 0.04, -0.04, -ARM_DROP + 0.1);
    applyBoneWorldDelta(b.LowerArmL, -0.08, 0, 0);
    applyBoneWorldDelta(b.UpperArmR, -0.05 + s * 0.04, 0.04, ARM_DROP - 0.1);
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

// ── Hands that really touch things ────────────────────────────────────────────
// Two-bone arm IK. The torso bends forward (at the hips) only as far as needed
// for both hands to get within reach.

const ikShoulder = new Vector3();
const ikElbow = new Vector3();
const ikWrist = new Vector3();
const ikDir = new Vector3();
const ikCur = new Vector3();
const ikPole = new Vector3();
const ikGoal = new Vector3();
const ikHip = new Vector3();
const ikAxis = new Vector3();
const ikTmp = new Vector3();
const ikRootQ = new Quaternion();
const ikDelta = new Quaternion();
const ikWorldQ = new Quaternion();
const ikParentQ = new Quaternion();

export function rotateBoneWorld(bone: Object3D, delta: Quaternion): void {
  bone.getWorldQuaternion(ikWorldQ).premultiply(delta);
  (bone.parent as Object3D).getWorldQuaternion(ikParentQ).invert();
  bone.quaternion.copy(ikParentQ.multiply(ikWorldQ));
  bone.updateWorldMatrix(false, true);
}

function solveArm(rig: HumanRig, side: 'R' | 'L', target: Vector3): void {
  const up = rig.bones[`UpperArm${side}`]?.bone;
  const lo = rig.bones[`LowerArm${side}`]?.bone;
  const ha = rig.bones[`Hand${side}`]?.bone;
  if (!up || !lo || !ha) return;
  up.getWorldPosition(ikShoulder);
  lo.getWorldPosition(ikElbow);
  ha.getWorldPosition(ikWrist);
  const l1 = ikShoulder.distanceTo(ikElbow);
  const l2 = ikElbow.distanceTo(ikWrist);
  ikDir.subVectors(target, ikShoulder);
  const dist = Math.max(Math.abs(l1 - l2) + 0.03, Math.min((l1 + l2) * 0.985, ikDir.length()));
  ikDir.normalize();
  ikGoal.copy(ikShoulder).addScaledVector(ikDir, dist);

  // Elbow points down, back and slightly outward
  rig.root.getWorldQuaternion(ikRootQ);
  ikPole.set(side === 'R' ? -0.55 : 0.55, -0.8, -0.5).applyQuaternion(ikRootQ);
  ikPole.addScaledVector(ikDir, -ikPole.dot(ikDir)).normalize();
  const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  ikTmp.copy(ikShoulder).addScaledVector(ikDir, along).addScaledVector(ikPole, off);

  ikCur.subVectors(ikElbow, ikShoulder).normalize();
  ikTmp.sub(ikShoulder).normalize();
  rotateBoneWorld(up, ikDelta.setFromUnitVectors(ikCur, ikTmp));

  lo.getWorldPosition(ikElbow);
  ha.getWorldPosition(ikWrist);
  ikCur.subVectors(ikWrist, ikElbow).normalize();
  ikTmp.subVectors(ikGoal, ikElbow).normalize();
  rotateBoneWorld(lo, ikDelta.setFromUnitVectors(ikCur, ikTmp));
}

/** `maxBend` limits how far the trunk may lean (radians); past it only the arms stretch. */
export function reachWithHands(
  rig: HumanRig,
  right: Vector3 | null,
  left: Vector3 | null,
  maxBend = 1.04
): void {
  if (!right && !left) return;
  rig.root.updateWorldMatrix(true, true);
  const abdomen = rig.bones.Abdomen?.bone;
  const chest = rig.bones.Chest?.bone;
  if (abdomen && chest) {
    abdomen.getWorldPosition(ikHip);
    rig.root.getWorldQuaternion(ikRootQ);
    ikAxis.set(1, 0, 0).applyQuaternion(ikRootQ);
    let bend = 0;
    for (const [side, target] of [['R', right], ['L', left]] as const) {
      const up = rig.bones[`UpperArm${side}`]?.bone;
      const lo = rig.bones[`LowerArm${side}`]?.bone;
      const ha = rig.bones[`Hand${side}`]?.bone;
      if (!target || !up || !lo || !ha) continue;
      up.getWorldPosition(ikShoulder);
      lo.getWorldPosition(ikElbow);
      ha.getWorldPosition(ikWrist);
      const reach = (ikShoulder.distanceTo(ikElbow) + ikElbow.distanceTo(ikWrist)) * 0.96;
      ikCur.subVectors(ikShoulder, ikHip);
      let best = 0;
      let bestD = Infinity;
      for (let a = 0; a <= maxBend; a += 0.04) {
        const d = ikTmp.copy(ikCur).applyAxisAngle(ikAxis, a).add(ikHip).distanceTo(target);
        if (d < bestD - 1e-4) {
          bestD = d;
          best = a;
        }
        if (d <= reach) break;
      }
      bend = Math.max(bend, best);
    }
    if (bend > 0.001) {
      // Most of the bend comes from the hips, the rest rounds the back
      rotateBoneWorld(abdomen, ikDelta.setFromAxisAngle(ikAxis, bend * 0.85));
      rotateBoneWorld(chest, ikDelta.setFromAxisAngle(ikAxis, bend * 0.25));
    }
  }
  if (right) solveArm(rig, 'R', right);
  if (left) solveArm(rig, 'L', left);
}

export interface RigSnapshot {
  y: number;
  quats: Map<Object3D, Quaternion>;
}

export function captureRig(rig: HumanRig, into?: RigSnapshot): RigSnapshot {
  const snap = into ?? { y: 0, quats: new Map<Object3D, Quaternion>() };
  snap.y = rig.modelRoot.position.y;
  for (const key in rig.bones) {
    const bone = rig.bones[key].bone;
    const q = snap.quats.get(bone);
    if (q) q.copy(bone.quaternion);
    else snap.quats.set(bone, bone.quaternion.clone());
  }
  return snap;
}

/** Blend the current pose out of an earlier snapshot (w = 0 → snapshot, 1 → current). */
export function blendRigFrom(rig: HumanRig, snap: RigSnapshot, w: number): void {
  rig.modelRoot.position.y = snap.y + (rig.modelRoot.position.y - snap.y) * w;
  snap.quats.forEach((q, bone) => {
    ikWorldQ.copy(q).slerp(bone.quaternion, w);
    bone.quaternion.copy(ikWorldQ);
  });
}

// ============================================================
// Applies the family choreography to the scene: bodies, car doors,
// trunk cargo, tent, picnic cloth and hand-packed items.
// Objects are moved by hands or lie still — nothing travels on its own.
// ============================================================

import { BufferAttribute, Quaternion, Vector3, type Group, type Object3D } from 'three';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import type { CampSiteAssembly } from './assets/campProps';
import {
  animateHumanRig,
  blendRigFrom,
  captureRig,
  reachWithHands,
  type HumanRig,
  type LoadedFamilyRoster,
  type RigSnapshot,
} from './assets/humanModels';
import type { CarAssembly } from './assets/vehicleModels';
import type { CinematicAudioMotionCues } from './cinematicAudio';
import {
  CARGO,
  CLOTH_X,
  DOOR_MAX_RAD,
  PACK_ITEMS,
  TAILGATE_MAX_RAD,
  doorOpenT,
  evaluateActor,
  evaluateCargo,
  evaluateCloth,
  evaluateTent,
  ramp,
  tailgateOpenT,
  type ActorFrame,
  type CargoId,
  type ClothState,
  type FamilyRole,
  type PackItem,
  type Vec3,
} from './familyChoreography';
import { CUT_CAMP, CUT_FOLD, CUT_PACK, CUT_PICNIC } from './timeline';

const ROLES: FamilyRole[] = ['father', 'mother', 'son', 'daughter'];
const UP = new Vector3(0, 1, 0);

export interface FamilyStage {
  camp: CampSiteAssembly;
  update: (
    t: number,
    family: LoadedFamilyRoster | null,
    suv: CarAssembly | null,
    cues: CinematicAudioMotionCues
  ) => void;
}

export function createFamilyStage(camp: CampSiteAssembly): FamilyStage {
  const snapshots: Partial<Record<FamilyRole, RigSnapshot>> = {};
  const handR = new Vector3();
  const handL = new Vector3();
  const tmp = new Vector3();
  const rest = new Vector3();
  const side = new Vector3();
  const quat = new Quaternion();
  const restQuat = new Quaternion();

  const clothAttr = camp.blanketMesh.geometry.getAttribute('position') as BufferAttribute;
  const clothRest = Float32Array.from(clothAttr.array as ArrayLike<number>);
  const clothOrigin = camp.blanketMesh.position.clone();
  let clothIsFlat = true;

  const cargo: Record<CargoId, Group> = {
    cooler: camp.coolerGroup,
    basket: camp.basketGroup,
    tentBag: camp.tentBagGroup,
    blanketRoll: camp.blanketRollGroup,
    packSon: camp.backpackGroup,
    packDaughter: camp.backpackSmallGroup,
    trash: camp.trashGroup,
  };

  const poseBody = (rig: HumanRig, f: ActorFrame, suv: CarAssembly | null) => {
    animateHumanRig(rig, f.pose, f.phase, f.reach, f.gait, f.rawPhase);
    if (!f.hands) return;
    const place = (v: Vec3 | null | undefined, out: Vector3): Vector3 | null => {
      if (!v) return null;
      out.set(v[0], v[1], v[2]);
      if (f.seated && suv) suv.root.localToWorld(out);
      return out;
    };
    // On her knees a person leans, but does not fold in half
    reachWithHands(rig, place(f.hands.r, handR), place(f.hands.l, handL), f.pose === 'kneel_low' ? 0.6 : undefined);
  };

  const updateActor = (
    role: FamilyRole,
    t: number,
    rig: HumanRig,
    suv: CarAssembly | null,
    cues: CinematicAudioMotionCues
  ) => {
    const { frame, from, blend } = evaluateActor(role, t);
    rig.root.visible = Boolean(suv?.root.visible) || (t >= CUT_CAMP && t < 76);
    if (!rig.root.visible) return;
    if (frame.seated && suv) {
      rig.root.position.set(frame.x, frame.y, frame.z);
      suv.root.localToWorld(rig.root.position);
      rig.root.quaternion.copy(suv.root.quaternion);
    } else {
      rig.root.position.set(frame.x, frame.y, frame.z);
      rig.root.quaternion.setFromAxisAngle(UP, frame.yaw);
    }
    if (from) {
      poseBody(rig, from, suv);
      snapshots[role] = captureRig(rig, snapshots[role]);
    }
    poseBody(rig, frame, suv);
    if (from) blendRigFrom(rig, snapshots[role] as RigSnapshot, blend);
    rig.root.updateMatrixWorld(true);

    if (frame.speedMps > 0.25) cues.familyWalkingCount = (cues.familyWalkingCount ?? 0) + 1;
    if (frame.hands && !frame.seated && t > 38.5) cues.picnicHandling = true;
  };

  const handPosition = (rig: HumanRig, hand: 'r' | 'l', out: Vector3) =>
    (hand === 'r' ? rig.handMountR : rig.handMountL).getWorldPosition(out);

  const updateCargo = (
    id: CargoId,
    t: number,
    family: LoadedFamilyRoster | null,
    suv: CarAssembly | null
  ) => {
    const prop = cargo[id];
    const p = evaluateCargo(id, t);
    const carVisible = Boolean(suv?.root.visible);
    prop.visible = p.kind === 'ground' || (p.kind === 'car' && carVisible) || (p.kind === 'hand' && Boolean(family));
    if (!prop.visible || p.kind === 'hidden') return;

    const toCar = (pos: Vec3, yaw: number) => {
      rest.set(pos[0], pos[1], pos[2]);
      restQuat.setFromAxisAngle(UP, yaw);
      if (suv) {
        suv.root.localToWorld(rest);
        restQuat.premultiply(suv.root.quaternion);
      }
    };

    if (p.kind === 'ground') {
      prop.position.set(p.x, sampleTerrainHeight(p.x, p.z), p.z);
      prop.quaternion.setFromAxisAngle(UP, p.yaw);
      return;
    }
    if (p.kind === 'car') {
      toCar(p.pos, p.yaw);
      prop.position.copy(rest);
      prop.quaternion.copy(restQuat);
      return;
    }
    const rig = (family as LoadedFamilyRoster)[p.role];
    handPosition(rig, p.hand, tmp);
    tmp.y -= CARGO[id].grip;
    // Hold it a little away from the leg
    side.set(p.hand === 'r' ? -0.05 : 0.05, 0, 0).applyQuaternion(rig.root.quaternion);
    tmp.add(side);
    const isPack = id === 'packSon' || id === 'packDaughter';
    quat.setFromAxisAngle(UP, isPack ? Math.PI : Math.PI / 2).premultiply(rig.root.quaternion);
    if (p.from && p.blend < 1) {
      toCar(p.from, p.fromYaw ?? 0);
      tmp.lerpVectors(rest, tmp, p.blend);
      quat.slerpQuaternions(restQuat, quat, p.blend);
    }
    prop.position.copy(tmp);
    prop.quaternion.copy(quat);
  };

  const updateCloth = (c: ClothState, t: number) => {
    const mesh = camp.blanketMesh;
    mesh.visible = c.visible;
    if (!c.visible) return;
    mesh.position.copy(clothOrigin);
    mesh.scale.setScalar(1);
    if (c.flat) {
      if (!clothIsFlat) {
        (clothAttr.array as Float32Array).set(clothRest);
        clothAttr.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
        clothIsFlat = true;
      }
      return;
    }
    clothIsFlat = false;
    const yA = sampleTerrainHeight(CLOTH_X, c.zA) + c.hA;
    const yB = sampleTerrainHeight(CLOTH_X, c.zB) + c.hB;
    const lift = Math.min(1, Math.min(c.hA, c.hB) / 0.55);
    for (let i = 0; i < clothAttr.count; i++) {
      const rx = clothRest[i * 3];
      const v = (clothRest[i * 3 + 2] + 0.925) / 1.85;
      const x = rx * (1 - c.gather * (0.4 + 0.6 * lift));
      const z = c.zA + (c.zB - c.zA) * v;
      const corner = Math.max(0, (Math.abs(x) - 0.36) / 0.8);
      const wave = Math.sin(rx * 4.6 + t * 3.4 + v * 5) * 0.022 + Math.sin(v * 9 - t * 4.2) * 0.016;
      const y =
        yA + (yB - yA) * v - c.sag * 4 * v * (1 - v) - corner * corner * 0.34 * lift + wave * lift;
      const floor = sampleTerrainHeight(CLOTH_X + x, z) + 0.045 + Math.abs(wave) * 0.6 * lift;
      clothAttr.setXYZ(i, CLOTH_X + x - clothOrigin.x, Math.max(floor, y) - clothOrigin.y, z - clothOrigin.z);
    }
    clothAttr.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  };

  const updateItems = (t: number, family: LoadedFamilyRoster | null) => {
    const basket = camp.basketGroup.position;
    let packed = 0;
    for (const item of camp.items) {
      item.group.visible = t >= CUT_PICNIC && t < CUT_FOLD;
      item.group.position.copy(item.restPos);
      if (!item.packId || t < CUT_PACK || !family) continue;
      const spec = PACK_ITEMS[item.packId] as PackItem;
      const slot = packed++;
      if (t < spec.pick - 0.1) continue;
      handPosition(family[spec.role], spec.hand, tmp);
      tmp.y -= spec.grip;
      if (t < spec.drop) {
        item.group.position.lerpVectors(item.restPos, tmp, ramp(spec.pick - 0.1, spec.pick + 0.1, t));
      } else {
        // Lowered into the basket
        const tall = spec.grip > 0.1;
        rest.set(
          basket.x + (tall ? (slot % 2 ? 0.1 : -0.1) : 0),
          basket.y + (tall ? 0.05 : 0.13 + slot * 0.012),
          basket.z
        );
        tmp.set(basket.x, basket.y + 0.44, basket.z);
        item.group.position.lerpVectors(tmp, rest, ramp(spec.drop, spec.drop + 0.3, t));
      }
    }
  };

  const setScale = (o: Object3D, xz: number, y: number) => o.scale.set(xz, y, xz);

  return {
    camp,
    update(t, family, suv, cues) {
      if (suv) {
        const { fl, fr, rl, rr } = suv.doorPivots;
        // fl/rl sit on −X (passenger side), fr/rr on +X (driver side)
        if (fl) fl.rotation.y = DOOR_MAX_RAD * doorOpenT('mother', t);
        if (rl) rl.rotation.y = DOOR_MAX_RAD * doorOpenT('son', t);
        if (fr) fr.rotation.y = -DOOR_MAX_RAD * doorOpenT('father', t);
        if (rr) rr.rotation.y = -DOOR_MAX_RAD * doorOpenT('daughter', t);
        if (suv.tailgatePivot) suv.tailgatePivot.rotation.x = -TAILGATE_MAX_RAD * tailgateOpenT(t);
        suv.root.updateMatrixWorld(true);
      }

      if (family) for (const role of ROLES) updateActor(role, t, family[role], suv, cues);
      for (const id of Object.keys(cargo) as CargoId[]) updateCargo(id, t, family, suv);

      const tent = evaluateTent(t);
      camp.tentGroup.visible = tent.visible;
      camp.tentGroup.scale.setScalar(1);
      // Long poles lie wide and flat, then arch up; the fabric follows them
      setScale(camp.tentPoles, 1.24 - 0.24 * tent.poles, 0.03 + 0.97 * tent.poles);
      setScale(camp.tentFabric, 1.04 - 0.04 * tent.fabric, 0.05 + 0.95 * tent.fabric);

      updateCloth(evaluateCloth(t), t);
      updateItems(t, family);

      const campReady = t >= CUT_PICNIC && t < CUT_FOLD;
      for (const chair of camp.chairs) chair.visible = campReady;
      camp.meatGroup.visible = t >= CUT_PICNIC && t < CUT_PACK;
      if (camp.coolerLidPivot) camp.coolerLidPivot.rotation.x = t >= CUT_PICNIC && t < CUT_PACK ? -0.88 : 0;
    },
  };
}

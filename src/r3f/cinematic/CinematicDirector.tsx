'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CatmullRomCurve3,
  Color,
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PointLight,
  TubeGeometry,
  Vector3,
} from 'three';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { useCinematicStore } from '@/store/cinematicStore';
import {
  buildCampSiteAssembly,
  buildDirtRoadGeometry,
  type CampSiteAssembly,
} from './assets/campProps';
import {
  animateHumanRig,
  loadAllCharacterRigs,
  type LoadedHumanRoster,
} from './assets/humanModels';
import {
  loadAllVehicleFleet,
  type LoadedVehicleFleet,
} from './assets/vehicleModels';
import { CinematicAudioEngine } from './cinematicAudio';
import { CinematicEffects } from './CinematicEffects';
import {
  CAMPFIRE_POS,
  EMBER_LANDING_POS,
  evaluateCinematicCamera,
  evaluateCinematicStory,
  PICNIC_CENTER_X,
  PICNIC_CENTER_Z,
  SUV_PARKED_POS,
  type CinematicStoryState,
} from './timeline';

function disposeHierarchy(root: Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m: Material) => m.dispose());
      } else {
        (mesh.material as Material).dispose();
      }
    }
  });
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function smooth(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

interface MountedStageAssets {
  camp: CampSiteAssembly;
  fleet: LoadedVehicleFleet;
  roster: LoadedHumanRoster;
  hoseMeshes: Mesh[];
  hoseMat: MeshStandardMaterial;
}

export const CinematicDirector: React.FC = () => {
  const status = useCinematicStore((s) => s.status);
  const { camera } = useThree();

  const stageGroupRef = useRef<Group | null>(null);
  const roadMeshRef = useRef<Mesh | null>(null);
  const stageRef = useRef<MountedStageAssets | null>(null);
  const audioRef = useRef<CinematicAudioEngine | null>(null);

  const elapsedRef = useRef<number>(0);
  const storyRef = useRef<CinematicStoryState>(evaluateCinematicStory(0));
  const heliPosRef = useRef<Vector3>(new Vector3(14, 36, 74));
  const prevHeliPosRef = useRef<Vector3>(new Vector3(95, 44, 10));
  const heliSpeedRatioRef = useRef<number>(0);

  const hoseOriginsRef = useRef<Vector3[]>([
    new Vector3(),
    new Vector3(),
    new Vector3(),
  ]);
  const hoseTargetsRef = useRef<Vector3[]>([
    new Vector3(),
    new Vector3(),
    new Vector3(),
  ]);
  const beaconLightRef = useRef<PointLight | null>(null);

  // Rolling odometer state so car & fire truck tires rotate cleanly by arc distance
  const prevCarPosRef = useRef<Vector3 | null>(null);
  const carRollAngleRef = useRef<number>(0);
  const prevTruckPosRef = useRef<[Vector3 | null, Vector3 | null]>([null, null]);
  const truckRollAngleRef = useRef<[number, number]>([0, 0]);
  const dryGrassBaseCol = useMemo(() => new Color('#c29b45'), []);
  const dryGrassScorchCol = useMemo(() => new Color('#633b14'), []);
  const dryGrassCharCol = useMemo(() => new Color('#191512'), []);

  // Driving curves following terrain-grounded dirt track cleanly
  const suvRoadCurve = useMemo(
    () =>
      new CatmullRomCurve3([
        new Vector3(SUV_PARKED_POS[0], 0, SUV_PARKED_POS[2]),
        new Vector3(-16.5, 0, 124),
        new Vector3(-25.0, 0, 149),
        new Vector3(-36.0, 0, 185),
      ]),
    []
  );

  const truck1RoadCurve = useMemo(
    () =>
      new CatmullRomCurve3([
        new Vector3(-36.0, 0, 184),
        new Vector3(-24.0, 0, 146),
        new Vector3(-15.5, 0, 120),
        new Vector3(-12.2, 0, 101.5),
      ]),
    []
  );

  const truck2RoadCurve = useMemo(
    () =>
      new CatmullRomCurve3([
        new Vector3(-40.0, 0, 198),
        new Vector3(-27.0, 0, 158),
        new Vector3(-18.0, 0, 129),
        new Vector3(-15.4, 0, 113.5),
      ]),
    []
  );

  useEffect(() => {
    if (status !== 'PLAYING') return;
    const group = stageGroupRef.current;
    if (!group) return;

    let cancelled = false;
    prevCarPosRef.current = null;
    carRollAngleRef.current = 0;
    prevTruckPosRef.current = [null, null];
    truckRollAngleRef.current = [0, 0];

    // Mount dirt road immediately for frame 0 drone panorama
    const roadGeo = buildDirtRoadGeometry();
    const roadMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.0,
    });
    const roadMesh = new Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    roadMeshRef.current = roadMesh;
    group.add(roadMesh);

    const audio = new CinematicAudioEngine();
    audioRef.current = audio;

    // Position camera cleanly at t=0 immediately
    const initCam = evaluateCinematicCamera(0);
    camera.position.set(...initCam.pos);
    camera.lookAt(...initCam.target);

    // Load all verified GLTF/GLB assets cleanly in parallel
    void Promise.all([
      buildCampSiteAssembly(
        PICNIC_CENTER_X,
        PICNIC_CENTER_Z,
        CAMPFIRE_POS[0],
        CAMPFIRE_POS[2],
        EMBER_LANDING_POS[0],
        EMBER_LANDING_POS[2]
      ),
      loadAllVehicleFleet(),
      loadAllCharacterRigs(),
    ]).then(([camp, fleet, roster]) => {
      if (cancelled || !group) {
        disposeHierarchy(camp.root);
        camp.blanketTex.dispose();
        if (fleet) {
          disposeHierarchy(fleet.suv.root);
          disposeHierarchy(fleet.truck1.root);
          disposeHierarchy(fleet.truck2.root);
          disposeHierarchy(fleet.heli.root);
        }
        if (roster) {
          disposeHierarchy(roster.father.root);
          disposeHierarchy(roster.mother.root);
          disposeHierarchy(roster.son.root);
          disposeHierarchy(roster.daughter.root);
          roster.firefighters.forEach((f) => disposeHierarchy(f.root));
        }
        return;
      }

      if (!fleet || !roster) return;

      const hoseMat = new MeshStandardMaterial({ color: '#18181b', roughness: 0.72 });
      const ffFinalSpots: Array<[number, number]> = [
        [-1.0, 93.0],
        [2.0, 91.8],
        [5.0, 93.0],
      ];
      const hoseMeshes: Mesh[] = [];
      for (let i = 0; i < roster.firefighters.length; i++) {
        const [fx, fz] = ffFinalSpots[i];
        const fy = sampleTerrainHeight(fx, fz);
        const tx = -9.8;
        const tz = 100.8;
        const midX = (tx + fx) * 0.5 + (i - 1) * 1.4;
        const midZ = (tz + fz) * 0.5 + 1.2;
        const curve = new CatmullRomCurve3([
          new Vector3(tx, sampleTerrainHeight(tx, tz) + 0.9, tz),
          new Vector3(midX, sampleTerrainHeight(midX, midZ) + 0.35, midZ),
          new Vector3(fx + 0.2, fy + 0.9, fz),
        ]);
        const hose = new Mesh(new TubeGeometry(curve, 18, 0.042, 7, false), hoseMat);
        hose.castShadow = true;
        hose.visible = false;
        hoseMeshes.push(hose);
        group.add(hose);
      }

      group.add(camp.root);
      group.add(fleet.suv.root);
      group.add(fleet.truck1.root);
      group.add(fleet.truck2.root);
      group.add(fleet.heli.root);
      group.add(roster.father.root);
      group.add(roster.mother.root);
      group.add(roster.son.root);
      group.add(roster.daughter.root);
      roster.firefighters.forEach((f) => {
        f.root.visible = false;
        group.add(f.root);
      });

      stageRef.current = { camp, fleet, roster, hoseMeshes, hoseMat };
    });

    return () => {
      cancelled = true;
      audio.dispose();
      audioRef.current = null;

      if (roadMeshRef.current) {
        group.remove(roadMeshRef.current);
        disposeHierarchy(roadMeshRef.current);
        roadMeshRef.current = null;
      }

      const st = stageRef.current;
      stageRef.current = null;
      if (st) {
        group.remove(
          st.camp.root,
          st.fleet.suv.root,
          st.fleet.truck1.root,
          st.fleet.truck2.root,
          st.fleet.heli.root,
          st.roster.father.root,
          st.roster.mother.root,
          st.roster.son.root,
          st.roster.daughter.root,
          ...st.roster.firefighters.map((f) => f.root),
          ...st.hoseMeshes
        );
        disposeHierarchy(st.camp.root);
        st.camp.blanketTex.dispose();
        disposeHierarchy(st.fleet.suv.root);
        disposeHierarchy(st.fleet.truck1.root);
        disposeHierarchy(st.fleet.truck2.root);
        disposeHierarchy(st.fleet.heli.root);
        disposeHierarchy(st.roster.father.root);
        disposeHierarchy(st.roster.mother.root);
        disposeHierarchy(st.roster.son.root);
        disposeHierarchy(st.roster.daughter.root);
        st.roster.firefighters.forEach((f) => disposeHierarchy(f.root));
        st.hoseMeshes.forEach((h) => disposeHierarchy(h));
      }
    };
  }, [status, camera]);

  useFrame((_, delta) => {
    const store = useCinematicStore.getState();
    if (store.status !== 'PLAYING') return;

    store.tickIntro(delta);
    const { elapsedSec: t, isMuted, volume } = useCinematicStore.getState();
    elapsedRef.current = t;
    const story = evaluateCinematicStory(t);
    storyRef.current = story;

    // 1. Always update smooth drone/crane/tracking camera
    const camPose = evaluateCinematicCamera(t);
    camera.position.set(...camPose.pos);
    camera.lookAt(...camPose.target);

    // 2. Drive synchronized state-based audio
    audioRef.current?.update(
      t,
      story,
      camera.position,
      heliPosRef.current,
      isMuted,
      volume
    );

    const stage = stageRef.current;
    if (!stage) return;

    const { camp, fleet, roster, hoseMeshes } = stage;

    // 3. Campfire Coal Glow & BBQ Meat Visibility (meat packed up in cleanup!)
    camp.bbqCoalMat.emissiveIntensity = 1.45 * story.campfireLevel;
    camp.meatGroup.visible = story.cleanupStageT < 0.35;

    // Dry Grass Scorch Visual Progression strictly triggered upon Ember Land
    if (story.emberLanded) {
      if (story.wildfireChar > 0.38) {
        camp.dryGrassMat.color
          .copy(dryGrassScorchCol)
          .lerp(dryGrassCharCol, Math.min(1, (story.wildfireChar - 0.38) / 0.45));
      } else {
        camp.dryGrassMat.color
          .copy(dryGrassBaseCol)
          .lerp(dryGrassScorchCol, Math.min(1, story.grassFireIntensity * 1.1));
      }
    } else {
      camp.dryGrassMat.color.copy(dryGrassBaseCol);
    }

    // 4. Collectible Picnic Plates, Bottles, Pans, Pots -> Into Basket & Cooler!
    for (const item of camp.collectibles) {
      if (t >= item.collectEndT) {
        item.group.visible = false;
        continue;
      }
      item.group.visible = true;
      if (t <= item.collectStartT) {
        item.group.position.copy(item.restPos);
        item.group.scale.setScalar(1);
      } else {
        const u = smooth((t - item.collectStartT) / (item.collectEndT - item.collectStartT));
        const target =
          item.targetCarrier === 'basket'
            ? camp.basketGroup.position
            : camp.coolerGroup.position;
        item.group.position.set(
          lerp(item.restPos.x, target.x, u),
          lerp(item.restPos.y, target.y + 0.25, u) + Math.sin(u * Math.PI) * 0.32,
          lerp(item.restPos.z, target.z, u)
        );
        item.group.scale.setScalar(Math.max(0.15, 1 - u * 0.72));
      }
    }

    // Checkered picnic blanket rolls & vanishes cleanly into basket before departure!
    if (story.blanketFoldT >= 0.98) {
      camp.blanketMesh.visible = false;
    } else {
      camp.blanketMesh.visible = true;
      const bScale = Math.max(0.08, 1 - story.blanketFoldT);
      camp.blanketMesh.scale.set(bScale, 1, bScale);
      const bx = lerp(PICNIC_CENTER_X + 0.72, camp.basketGroup.position.x, story.blanketFoldT);
      const bz = lerp(PICNIC_CENTER_Z + 0.95, camp.basketGroup.position.z, story.blanketFoldT);
      camp.blanketMesh.position.set(bx, sampleTerrainHeight(bx, bz), bz);
    }

    // 5. Realistic Multi-Stage Family Characters & Belongings Carrying
    const famVis = story.familyAlpha > 0.02;
    roster.father.root.visible = famVis;
    roster.mother.root.visible = famVis;
    roster.son.root.visible = famVis;
    roster.daughter.root.visible = famVis;

    const dep = story.familyDepartureT;
    const carReadyPosX = SUV_PARKED_POS[0] + 1.45;
    const carReadyPosZ = SUV_PARKED_POS[2];

    if (famVis) {
      const cleanup = story.cleanupStageT;
      const matX = PICNIC_CENTER_X + 0.72;
      const matZ = PICNIC_CENTER_Z + 0.95;

      // ── Father: Grills at Kettle BBQ -> collects Cooler & walks to Car trunk ──
      const grillStandX = CAMPFIRE_POS[0] - 1.92;
      const grillStandZ = CAMPFIRE_POS[2] + 0.85;
      const coolerX = camp.tablePos[0] + 0.72;
      const coolerZ = camp.tablePos[2] + 0.45;

      if (cleanup < 0.02) {
        roster.father.root.position.set(
          grillStandX,
          sampleTerrainHeight(grillStandX, grillStandZ),
          grillStandZ
        );
        roster.father.root.lookAt(CAMPFIRE_POS[0] - 1.38, roster.father.root.position.y, CAMPFIRE_POS[2] + 0.55);
        animateHumanRig(roster.father, 'tend_bbq', t);
      } else if (dep < 0.02) {
        const walkToCooler = smooth(cleanup * 1.45);
        const fx = lerp(grillStandX, coolerX + 0.42, walkToCooler);
        const fz = lerp(grillStandZ, coolerZ + 0.2, walkToCooler);
        roster.father.root.position.set(fx, sampleTerrainHeight(fx, fz), fz);
        roster.father.root.lookAt(coolerX, roster.father.root.position.y, coolerZ);
        animateHumanRig(
          roster.father,
          walkToCooler < 0.78 ? 'walk' : 'cleanup_reach',
          t,
          walkToCooler >= 0.78 ? 0.8 : 0
        );
      } else {
        const fx = lerp(coolerX + 0.42, carReadyPosX - 0.1, dep);
        const fz = lerp(coolerZ + 0.2, carReadyPosZ - 1.15, dep);
        roster.father.root.position.set(fx, sampleTerrainHeight(fx, fz), fz);
        roster.father.root.lookAt(carReadyPosX, roster.father.root.position.y, carReadyPosZ - 1.2);
        animateHumanRig(roster.father, 'carry_walk', t);
      }

      // Cooler tracked directly with Father's hands to SUV!
      camp.coolerGroup.visible = dep < 0.88;
      if (dep > 0.02) {
        camp.coolerGroup.position.set(
          roster.father.root.position.x - 0.35,
          roster.father.root.position.y + 0.72,
          roster.father.root.position.z - 0.15
        );
      }

      // ── Mother: Seated at Chair/Table -> gathers Plates & Basket -> carries to Car ──
      const chair0 = camp.chairSeatPositions[0];
      const basketHomeX = matX - 0.55;
      const basketHomeZ = matZ - 0.25;
      if (cleanup < 0.02) {
        roster.mother.root.position.set(chair0[0] + 0.08, chair0[1], chair0[2]);
        roster.mother.root.lookAt(camp.tablePos[0], chair0[1], camp.tablePos[2]);
        animateHumanRig(roster.mother, 'eat_sit', t);
      } else if (dep < 0.02) {
        const toBasket = smooth(Math.max(0, (cleanup - 0.42) / 0.58));
        const mx = lerp(chair0[0] + 0.25, basketHomeX + 0.28, toBasket);
        const mz = lerp(chair0[2] + 0.15, basketHomeZ + 0.28, toBasket);
        roster.mother.root.position.set(mx, sampleTerrainHeight(mx, mz), mz);
        roster.mother.root.lookAt(
          toBasket < 0.3 ? camp.tablePos[0] : basketHomeX,
          roster.mother.root.position.y,
          toBasket < 0.3 ? camp.tablePos[2] : basketHomeZ
        );
        animateHumanRig(roster.mother, toBasket > 0.15 && toBasket < 0.75 ? 'walk' : 'cleanup_reach', t, 0.72);
      } else {
        const mx = lerp(basketHomeX + 0.28, carReadyPosX, dep);
        const mz = lerp(basketHomeZ + 0.28, carReadyPosZ + 0.25, dep);
        roster.mother.root.position.set(mx, sampleTerrainHeight(mx, mz), mz);
        roster.mother.root.lookAt(SUV_PARKED_POS[0], roster.mother.root.position.y, SUV_PARKED_POS[2]);
        animateHumanRig(roster.mother, 'carry_walk', t);
      }

      camp.basketGroup.visible = dep < 0.88;
      if (dep > 0.02) {
        camp.basketGroup.position.set(
          roster.mother.root.position.x - 0.25,
          roster.mother.root.position.y + 0.78,
          roster.mother.root.position.z
        );
      }

      // ── Son: Plays near clearing edge -> grabs Backpack -> walks with Family ──
      const playEnd = Math.min(11.2, t);
      const sPlayX = PICNIC_CENTER_X + 2.6 + Math.cos(playEnd * 0.85) * 1.65;
      const sPlayZ = PICNIC_CENTER_Z + 2.6 + Math.sin(playEnd * 0.85) * 1.3;
      const packX = matX + 0.82;
      const packZ = matZ + 0.4;

      if (cleanup < 0.02) {
        roster.son.root.position.set(sPlayX, sampleTerrainHeight(sPlayX, sPlayZ), sPlayZ);
        roster.son.root.rotation.y = -playEnd * 0.85;
        animateHumanRig(roster.son, 'play_tag', t);
      } else if (dep < 0.02) {
        const toPack = smooth(cleanup * 1.35);
        const sx = lerp(sPlayX, packX + 0.28, toPack);
        const sz = lerp(sPlayZ, packZ + 0.2, toPack);
        roster.son.root.position.set(sx, sampleTerrainHeight(sx, sz), sz);
        roster.son.root.lookAt(packX, roster.son.root.position.y, packZ);
        animateHumanRig(roster.son, toPack < 0.75 ? 'walk' : 'cleanup_reach', t, 0.78);
      } else {
        const sx = lerp(packX + 0.28, carReadyPosX, dep);
        const sz = lerp(packZ + 0.2, carReadyPosZ - 0.55, dep);
        roster.son.root.position.set(sx, sampleTerrainHeight(sx, sz), sz);
        roster.son.root.lookAt(SUV_PARKED_POS[0], roster.son.root.position.y, SUV_PARKED_POS[2]);
        animateHumanRig(roster.son, 'carry_walk', t + 0.25);
      }

      camp.backpackGroup.visible = dep < 0.88;
      if (dep > 0.02) {
        camp.backpackGroup.position.set(
          roster.son.root.position.x + 0.14,
          roster.son.root.position.y + 0.68,
          roster.son.root.position.z + 0.14
        );
      }

      // ── Daughter: Seated on Checkered Mat -> cleans bottle/pack -> walks to Car ──
      const dMatX = matX - 0.08;
      const dMatZ = matZ + 0.36;
      const smallPackX = camp.tablePos[0] - 0.52;
      const smallPackZ = camp.tablePos[2] + 0.62;

      if (cleanup < 0.02) {
        roster.daughter.root.position.set(dMatX, sampleTerrainHeight(dMatX, dMatZ), dMatZ);
        roster.daughter.root.lookAt(matX, roster.daughter.root.position.y, matZ - 0.2);
        animateHumanRig(roster.daughter, 'eat_sit_mat', t + 0.4);
      } else if (dep < 0.02) {
        const toSmallPack = smooth(Math.max(0, (cleanup - 0.35) / 0.65));
        const dx = lerp(dMatX, smallPackX + 0.26, toSmallPack);
        const dz = lerp(dMatZ, smallPackZ + 0.2, toSmallPack);
        roster.daughter.root.position.set(dx, sampleTerrainHeight(dx, dz), dz);
        roster.daughter.root.lookAt(smallPackX, roster.daughter.root.position.y, smallPackZ);
        animateHumanRig(
          roster.daughter,
          toSmallPack > 0.18 && toSmallPack < 0.72 ? 'walk' : 'cleanup_reach',
          t + 0.5,
          0.74
        );
      } else {
        const dx = lerp(smallPackX + 0.26, carReadyPosX, dep);
        const dz = lerp(smallPackZ + 0.2, carReadyPosZ + 0.8, dep);
        roster.daughter.root.position.set(dx, sampleTerrainHeight(dx, dz), dz);
        roster.daughter.root.lookAt(SUV_PARKED_POS[0], roster.daughter.root.position.y, SUV_PARKED_POS[2]);
        animateHumanRig(roster.daughter, 'carry_walk', t + 0.55);
      }

      camp.backpackSmallGroup.visible = dep < 0.88;
      if (dep > 0.02) {
        camp.backpackSmallGroup.position.set(
          roster.daughter.root.position.x + 0.1,
          roster.daughter.root.position.y + 0.58,
          roster.daughter.root.position.z + 0.12
        );
      }
    } else {
      camp.coolerGroup.visible = false;
      camp.basketGroup.visible = false;
      camp.backpackGroup.visible = false;
      camp.backpackSmallGroup.visible = false;
    }

    // 6. Family Car Smooth Departure, Front Steering & Accurate Odometer Wheel Spin
    const carGone = story.carDepartureT >= 0.99;
    fleet.suv.root.visible = !carGone;
    if (!carGone) {
      // Ease-in throttle curve so car accelerates cleanly out of parking spot
      const u = Math.pow(story.carDepartureT, 1.35);
      const p = suvRoadCurve.getPoint(u);
      const pAhead = suvRoadCurve.getPoint(Math.min(1, u + 0.02));
      const pNextTurn = suvRoadCurve.getPoint(Math.min(1, u + 0.06));
      p.y = sampleTerrainHeight(p.x, p.z);
      fleet.suv.root.position.copy(p);
      fleet.suv.root.lookAt(pAhead.x, sampleTerrainHeight(pAhead.x, pAhead.z), pAhead.z);

      // Compute front wheel steer angle from ahead tangent curvature
      const dir1 = new Vector3().subVectors(pAhead, p).normalize();
      const dir2 = new Vector3().subVectors(pNextTurn, pAhead).normalize();
      const steerYaw = Math.max(-0.38, Math.min(0.38, (dir1.x * dir2.z - dir1.z * dir2.x) * -3.5));
      for (const pivot of fleet.suv.frontSteerPivots) {
        pivot.rotation.y = steerYaw;
      }

      // Accurate wheel rotation based on physical travel distance (zero sliding)
      if (prevCarPosRef.current) {
        const dist = p.distanceTo(prevCarPosRef.current);
        if (dist < 4.0) {
          carRollAngleRef.current += dist / fleet.suv.wheelRadius;
        }
      } else {
        prevCarPosRef.current = new Vector3();
      }
      prevCarPosRef.current.copy(p);
      for (const wg of fleet.suv.wheelRollGroups) {
        wg.rotation.x = carRollAngleRef.current;
      }

      // Realistic brake lights as family boards, headlights illuminating on ignition/drive
      const boardingLights = t >= 15.6 && t < 16.95;
      const drivingLights = story.carDepartureT > 0.01;
      fleet.suv.headLightMat.emissiveIntensity = drivingLights ? 2.1 : 0.2;
      fleet.suv.tailLightMat.emissiveIntensity = boardingLights
        ? 2.4
        : drivingLights
        ? 1.1
        : 0.3;

      // Subtle suspension weight-transfer pitch during initial pull-away
      const accelTilt =
        story.carDepartureT > 0.01 && story.carDepartureT < 0.35
          ? -0.025 * Math.sin((story.carDepartureT / 0.35) * Math.PI)
          : 0;
      fleet.suv.chassisTiltGroup.rotation.x = accelTilt;
    }

    // 7. Aerodynamic Firefighting Helicopter Flight, Centered Rotor Spin & Pendulum Bucket
    fleet.heli.root.visible = story.heliActive;
    if (story.heliActive) {
      let hx = 14.5;
      let hy = 36.0;
      let hz = 74.0;
      let pitch = 0;
      let yaw = -Math.PI * 0.65;
      let roll = 0;

      if (t < 33.2) {
        const u = Math.min(1, Math.max(0, (t - 30.8) / 2.4));
        const e = u * (2 - u);
        hx = lerp(95, 14.5, e);
        hz = lerp(10, 75.0, e);
        hy = sampleTerrainHeight(hx, hz) + lerp(44, 36.0, e);
        pitch = 0.14 * (1 - e * 0.65);
        roll = 0.2 * Math.sin(u * Math.PI);
        yaw = Math.atan2(14.5 - 95, 75 - 10);
      } else if (t < 36.6) {
        const u = (t - 33.2) / 3.4;
        hx = 14.5 - u * 3.0;
        hz = 75.0 - u * 4.0;
        hy = sampleTerrainHeight(hx, hz) + 36.0 + Math.sin(t * 2.2) * 0.42;
        pitch = 0.025;
        roll = 0.04;
        yaw = -Math.PI * 0.55 - u * 0.22;
      } else {
        const u = Math.min(1, (t - 36.6) / 8.4);
        hx = 11.5 - u * 75;
        hz = 71.0 - u * 130;
        hy = sampleTerrainHeight(hx, hz) + 38 + u * 32;
        pitch = 0.11;
        roll = -0.14 * Math.sin(u * Math.PI);
        yaw = Math.atan2(-75, -130);
      }

      fleet.heli.root.position.set(hx, hy, hz);
      fleet.heli.root.rotation.set(pitch, yaw, roll);
      heliPosRef.current.set(hx, hy, hz);

      const moveDist = heliPosRef.current.distanceTo(prevHeliPosRef.current);
      prevHeliPosRef.current.copy(heliPosRef.current);
      heliSpeedRatioRef.current = Math.min(1, moveDist / Math.max(0.001, delta * 28));

      fleet.heli.mainRotorPivot.rotation.y += delta * 28;
      fleet.heli.tailRotorPivot.rotation.x += delta * 54;
      // Pendulum cable bucket lags naturally against airframe motion and levels cleanly on hover/drop
      fleet.heli.bucketRigGroup.rotation.x =
        -pitch * 0.85 - heliSpeedRatioRef.current * 0.22 + Math.sin(t * 2.8) * 0.035;
      fleet.heli.bucketRigGroup.rotation.z = -roll * 0.55;
    }

    // 8. Sculpted Fire Engine Convoy Driving & Ground Crew Hose Deployment
    const trucksVisible = t >= 36.4;
    fleet.truck1.root.visible = trucksVisible;
    fleet.truck2.root.visible = trucksVisible;

    if (trucksVisible) {
      // Smooth braking deceleration into parking zone
      const easeBrake = 1 - Math.pow(1 - story.truckArrivalT, 2.1);

      const p1 = truck1RoadCurve.getPoint(easeBrake);
      const a1 = truck1RoadCurve.getPoint(Math.min(1, easeBrake + 0.02));
      p1.y = sampleTerrainHeight(p1.x, p1.z);
      fleet.truck1.root.position.copy(p1);
      fleet.truck1.root.lookAt(a1.x, sampleTerrainHeight(a1.x, a1.z), a1.z);

      const t2Frac = Math.max(0, easeBrake * 0.96);
      const p2 = truck2RoadCurve.getPoint(t2Frac);
      const a2 = truck2RoadCurve.getPoint(Math.min(1, t2Frac + 0.02));
      p2.y = sampleTerrainHeight(p2.x, p2.z);
      fleet.truck2.root.position.copy(p2);
      fleet.truck2.root.lookAt(a2.x, sampleTerrainHeight(a2.x, a2.z), a2.z);

      // Physical tire spin matched to distance traveled
      const updateTruckRoll = (idx: 0 | 1, curPos: Vector3, wheels: Group[], r: number) => {
        const prev = prevTruckPosRef.current[idx];
        if (prev) {
          const d = curPos.distanceTo(prev);
          if (d < 4.0) truckRollAngleRef.current[idx] += d / r;
        } else {
          prevTruckPosRef.current[idx] = new Vector3();
        }
        prevTruckPosRef.current[idx]!.copy(curPos);
        wheels.forEach((w) => {
          w.rotation.x = truckRollAngleRef.current[idx];
        });
      };
      updateTruckRoll(0, p1, fleet.truck1.wheels, fleet.truck1.wheelRadius);
      updateTruckRoll(1, p2, fleet.truck2.wheels, fleet.truck2.wheelRadius);

      const strobe = Math.sin(t * 14) > 0;
      fleet.truck1.beaconRedMat.emissiveIntensity = strobe ? 2.4 : 0.2;
      fleet.truck1.beaconBlueMat.emissiveIntensity = strobe ? 0.2 : 2.4;
      fleet.truck2.beaconRedMat.emissiveIntensity = strobe ? 0.2 : 2.4;
      fleet.truck2.beaconBlueMat.emissiveIntensity = strobe ? 2.4 : 0.2;

      if (beaconLightRef.current) {
        beaconLightRef.current.position.set(p1.x, p1.y + 4.2, p1.z);
        beaconLightRef.current.color.set(strobe ? '#ef4444' : '#3b82f6');
        beaconLightRef.current.intensity = 4.8;
      }
    } else if (beaconLightRef.current) {
      beaconLightRef.current.intensity = 0;
    }

    // 9. Rigged Firefighters Sprinting Out from Engine 1 -> Bracing with Pressurized Hoses
    const crewsVis = story.groundCrewsActive;
    const crewStartSpots: Array<[number, number]> = [
      [-10.2, 102.2],
      [-10.8, 104.2],
      [-11.2, 106.0],
    ];
    const crewFinalSpots: Array<[number, number]> = [
      [-1.0, 93.0],
      [2.0, 91.8],
      [5.0, 93.0],
    ];
    const sprayTargets: Array<[number, number]> = [
      [10.5, 80.5],
      [14.0, 77.5],
      [17.5, 81.5],
    ];

    hoseMeshes.forEach((h) => {
      h.visible = crewsVis && story.crewAdvanceT > 0.72;
    });

    roster.firefighters.forEach((ff, idx) => {
      ff.root.visible = crewsVis;
      if (!crewsVis) return;

      const adv = smooth(story.crewAdvanceT);
      const fx = lerp(crewStartSpots[idx][0], crewFinalSpots[idx][0], adv);
      const fz = lerp(crewStartSpots[idx][1], crewFinalSpots[idx][1], adv);
      const [tx, tz] = sprayTargets[idx];
      const fy = sampleTerrainHeight(fx, fz);
      const ty = sampleTerrainHeight(tx, tz) + 1.8;

      ff.root.position.set(fx, fy, fz);
      ff.root.lookAt(tx, fy, tz);
      animateHumanRig(
        ff,
        adv < 0.96 ? 'firefighter_advance' : 'firefighter_hose',
        t + idx * 0.4
      );

      ff.root.updateMatrixWorld(true);
      ff.handMountR.getWorldPosition(hoseOriginsRef.current[idx]);
      hoseTargetsRef.current[idx].set(tx, ty, tz);
    });
  });

  if (status !== 'PLAYING') return null;

  return (
    <group name="cinematic-intro-stage">
      <group ref={stageGroupRef} />
      <pointLight ref={beaconLightRef} distance={26} decay={2} intensity={0} />
      <CinematicEffects
        storyRef={storyRef}
        elapsedRef={elapsedRef}
        heliPosRef={heliPosRef}
        hoseOriginsRef={hoseOriginsRef}
        hoseTargetsRef={hoseTargetsRef}
      />
    </group>
  );
};

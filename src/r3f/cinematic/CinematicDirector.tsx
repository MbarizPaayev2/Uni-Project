'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CatmullRomCurve3,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PointLight,
  TubeGeometry,
  Vector3,
} from 'three';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { useCinematicStore } from '@/store/cinematicStore';
import { buildCampSiteAssembly, buildDirtRoadGeometry } from './assets/campProps';
import { animateHumanRig, buildDetailedHumanRig } from './assets/humanModels';
import {
  buildDetailedFireTruck,
  buildDetailedHelicopter,
  buildDetailedSUV,
} from './assets/vehicleModels';
import { CinematicAudioEngine } from './cinematicAudio';
import { CinematicEffects } from './CinematicEffects';
import {
  CAMPFIRE_POS,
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
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

export const CinematicDirector: React.FC = () => {
  const status = useCinematicStore((s) => s.status);
  const isMuted = useCinematicStore((s) => s.isMuted);
  const { camera } = useThree();

  const stageGroupRef = useRef<Group | null>(null);
  const elapsedRef = useRef<number>(0);
  const storyRef = useRef<CinematicStoryState>(evaluateCinematicStory(0));
  const heliPosRef = useRef<Vector3>(new Vector3(14, 34, 74));
  const hoseOriginsRef = useRef<Vector3[]>([new Vector3(), new Vector3(), new Vector3()]);
  const hoseTargetsRef = useRef<Vector3[]>([new Vector3(), new Vector3(), new Vector3()]);
  const beaconLightRef = useRef<PointLight | null>(null);

  const audioRef = useRef<CinematicAudioEngine | null>(null);

  // Build all high-detail procedural 3D assets cleanly once when Playing
  const assets = useMemo(() => {
    if (status !== 'PLAYING') return null;

    const roadGeo = buildDirtRoadGeometry();
    const roadMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.0,
    });
    const roadMesh = new Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;

    const camp = buildCampSiteAssembly(
      PICNIC_CENTER_X,
      PICNIC_CENTER_Z,
      CAMPFIRE_POS[0],
      CAMPFIRE_POS[2]
    );

    const suv = buildDetailedSUV();
    const truck1 = buildDetailedFireTruck();
    const truck2 = buildDetailedFireTruck();
    const heli = buildDetailedHelicopter();

    const father = buildDetailedHumanRig('father');
    const mother = buildDetailedHumanRig('mother');
    const son = buildDetailedHumanRig('son');
    const daughter = buildDetailedHumanRig('daughter');

    const firefighters = [
      buildDetailedHumanRig('firefighter'),
      buildDetailedHumanRig('firefighter'),
      buildDetailedHumanRig('firefighter'),
    ];

    // Flexible pressurized black hoses snaking cleanly from Engine 1 manifold onto clearing ground
    const hoseMat = new MeshStandardMaterial({ color: '#18181b', roughness: 0.72 });
    const ffTargets = [
      [-1.0, 93.0],
      [2.0, 91.8],
      [5.0, 93.0],
    ];
    const hoseMeshes: Mesh[] = [];
    for (let i = 0; i < firefighters.length; i++) {
      const [fx, fz] = ffTargets[i];
      const fy = sampleTerrainHeight(fx, fz);
      const tx = -9.5;
      const tz = 100.5;
      const midX = (tx + fx) * 0.5 + (i - 1) * 1.4;
      const midZ = (tz + fz) * 0.5 + 1.2;
      const curve = new CatmullRomCurve3([
        new Vector3(tx, sampleTerrainHeight(tx, tz) + 0.9, tz),
        new Vector3(midX, sampleTerrainHeight(midX, midZ) + 0.38, midZ),
        new Vector3(fx + 0.2, fy + 0.92, fz),
      ]);
      const tubeGeo = new TubeGeometry(curve, 18, 0.045, 7, false);
      const hose = new Mesh(tubeGeo, hoseMat);
      hose.castShadow = true;
      hoseMeshes.push(hose);
    }

    return {
      roadMesh,
      camp,
      suv,
      truck1,
      truck2,
      heli,
      father,
      mother,
      son,
      daughter,
      firefighters,
      hoseMeshes,
      hoseMat,
    };
  }, [status]);

  // Mount / clean disposal lifecycle
  useEffect(() => {
    const group = stageGroupRef.current;
    if (!assets || !group) return;

    const audio = new CinematicAudioEngine();
    audioRef.current = audio;

    group.add(assets.roadMesh);
    group.add(assets.camp.root);
    group.add(assets.suv.root);
    group.add(assets.truck1.root);
    group.add(assets.truck2.root);
    group.add(assets.heli.root);
    group.add(assets.father.root);
    group.add(assets.mother.root);
    group.add(assets.son.root);
    group.add(assets.daughter.root);
    assets.firefighters.forEach((f) => {
      f.root.visible = false;
      group.add(f.root);
    });
    assets.hoseMeshes.forEach((h) => {
      h.visible = false;
      group.add(h);
    });

    // Place camera cleanly at frame 0 immediately without jump
    const initCam = evaluateCinematicCamera(0);
    camera.position.set(...initCam.pos);
    camera.lookAt(...initCam.target);

    return () => {
      audio.dispose();
      audioRef.current = null;

      group.remove(
        assets.roadMesh,
        assets.camp.root,
        assets.suv.root,
        assets.truck1.root,
        assets.truck2.root,
        assets.heli.root,
        assets.father.root,
        assets.mother.root,
        assets.son.root,
        assets.daughter.root,
        ...assets.firefighters.map((f) => f.root),
        ...assets.hoseMeshes
      );

      disposeHierarchy(assets.roadMesh);
      disposeHierarchy(assets.camp.root);
      disposeHierarchy(assets.suv.root);
      disposeHierarchy(assets.truck1.root);
      disposeHierarchy(assets.truck2.root);
      disposeHierarchy(assets.heli.root);
      disposeHierarchy(assets.father.root);
      disposeHierarchy(assets.mother.root);
      disposeHierarchy(assets.son.root);
      disposeHierarchy(assets.daughter.root);
      assets.firefighters.forEach((f) => disposeHierarchy(f.root));
      assets.hoseMeshes.forEach((h) => disposeHierarchy(h));
      assets.camp.blanketTex.dispose();
    };
  }, [assets, camera]);

  // Road curve for smooth realistic driving paths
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

  useFrame((_, delta) => {
    const store = useCinematicStore.getState();
    if (store.status !== 'PLAYING' || !assets) return;

    store.tickIntro(delta);
    const t = useCinematicStore.getState().elapsedSec;
    elapsedRef.current = t;
    const story = evaluateCinematicStory(t);
    storyRef.current = story;

    // Update spatial audio soundscape safely
    audioRef.current?.update(t, isMuted);

    // 1. Update Cinematic Camera Rig
    const camPose = evaluateCinematicCamera(t);
    camera.position.set(...camPose.pos);
    camera.lookAt(...camPose.target);

    // 2. Family Characters & Packing Animation (Scenes 01–03)
    const famVis = story.familyAlpha > 0.02;
    assets.father.root.visible = famVis;
    assets.mother.root.visible = famVis;
    assets.son.root.visible = famVis;
    assets.daughter.root.visible = famVis;

    if (famVis) {
      const dep = story.familyDepartureT;
      // Start positions at picnic / campfire
      const fatherStartX = CAMPFIRE_POS[0] - 1.15;
      const fatherStartZ = CAMPFIRE_POS[2] + 0.65;
      const motherStartX = PICNIC_CENTER_X - 0.55;
      const motherStartZ = PICNIC_CENTER_Z + 0.95;

      const fx = fatherStartX + (SUV_PARKED_POS[0] + 1.3 - fatherStartX) * dep;
      const fz = fatherStartZ + (SUV_PARKED_POS[2] + 0.4 - fatherStartZ) * dep;
      assets.father.root.position.set(fx, sampleTerrainHeight(fx, fz), fz);

      const mx = motherStartX + (SUV_PARKED_POS[0] + 1.2 - motherStartX) * dep;
      const mz = motherStartZ + (SUV_PARKED_POS[2] - 0.6 - motherStartZ) * dep;
      assets.mother.root.position.set(mx, sampleTerrainHeight(mx, mz), mz);

      // Kids play circular chase around sunlit meadow then walk back to car
      const playT = Math.min(12.2, t);
      const sxStart = PICNIC_CENTER_X + 2.8 + Math.cos(playT * 0.95) * 1.9;
      const szStart = PICNIC_CENTER_Z + 2.9 + Math.sin(playT * 0.95) * 1.4;
      const sx = sxStart + (SUV_PARKED_POS[0] + 1.4 - sxStart) * dep;
      const sz = szStart + (SUV_PARKED_POS[2] - 1.2 - szStart) * dep;
      assets.son.root.position.set(sx, sampleTerrainHeight(sx, sz), sz);

      const dxStart = PICNIC_CENTER_X + 2.8 + Math.cos(playT * 0.95 + 1.2) * 1.9;
      const dzStart = PICNIC_CENTER_Z + 2.9 + Math.sin(playT * 0.95 + 1.2) * 1.4;
      const dx = dxStart + (SUV_PARKED_POS[0] + 1.4 - dxStart) * dep;
      const dz = dzStart + (SUV_PARKED_POS[2] + 1.1 - dzStart) * dep;
      assets.daughter.root.position.set(dx, sampleTerrainHeight(dx, dz), dz);

      if (dep < 0.04) {
        // Picnic poses
        assets.father.root.lookAt(CAMPFIRE_POS[0], assets.father.root.position.y, CAMPFIRE_POS[2]);
        animateHumanRig(assets.father, 'cook_grill', t);

        assets.mother.root.lookAt(PICNIC_CENTER_X, assets.mother.root.position.y, PICNIC_CENTER_Z);
        animateHumanRig(assets.mother, 'sit_blanket', t);

        assets.son.root.rotation.y = -playT * 0.95;
        animateHumanRig(assets.son, 'play_run', t);
        assets.daughter.root.rotation.y = -(playT * 0.95 + 1.2);
        animateHumanRig(assets.daughter, 'play_run', t + 0.5);
      } else {
        // Walking cleanly toward parked SUV
        assets.father.root.lookAt(SUV_PARKED_POS[0], assets.father.root.position.y, SUV_PARKED_POS[2]);
        animateHumanRig(assets.father, 'walk', t);

        assets.mother.root.lookAt(SUV_PARKED_POS[0], assets.mother.root.position.y, SUV_PARKED_POS[2]);
        animateHumanRig(assets.mother, t < 12.8 ? 'pack_basket' : 'walk', t);

        assets.son.root.lookAt(SUV_PARKED_POS[0], assets.son.root.position.y, SUV_PARKED_POS[2]);
        animateHumanRig(assets.son, 'walk', t + 0.3);

        assets.daughter.root.lookAt(SUV_PARKED_POS[0], assets.daughter.root.position.y, SUV_PARKED_POS[2]);
        animateHumanRig(assets.daughter, 'walk', t + 0.7);
      }
    }

    // Mother packs wicker basket smoothly onto car
    assets.camp.basketGroup.visible = story.familyDepartureT < 0.85;
    if (story.familyDepartureT > 0.05) {
      const carry = Math.min(1, story.familyDepartureT);
      const bx = PICNIC_CENTER_X - 0.72 + (SUV_PARKED_POS[0] - (PICNIC_CENTER_X - 0.72)) * carry;
      const bz = PICNIC_CENTER_Z + 0.15 + (SUV_PARKED_POS[2] - (PICNIC_CENTER_Z + 0.15)) * carry;
      assets.camp.basketGroup.position.set(bx, sampleTerrainHeight(bx, bz) + 0.7, bz);
    }

    // 3. Family SUV Parking -> Driving South Along Dirt Road
    const suvGone = story.carDepartureT >= 0.99;
    assets.suv.root.visible = !suvGone;
    if (!suvGone) {
      const p = suvRoadCurve.getPoint(story.carDepartureT);
      const pAhead = suvRoadCurve.getPoint(Math.min(1, story.carDepartureT + 0.02));
      p.y = sampleTerrainHeight(p.x, p.z);
      assets.suv.root.position.copy(p);
      assets.suv.root.lookAt(pAhead.x, sampleTerrainHeight(pAhead.x, pAhead.z), pAhead.z);
      assets.suv.headLightMat.emissiveIntensity = story.carDepartureT > 0.01 ? 1.8 : 0.25;
      assets.suv.tailLightMat.emissiveIntensity = story.carDepartureT > 0.01 ? 1.6 : 0.35;
      for (const w of assets.suv.wheels) {
        w.rotation.x = story.carDepartureT * 42;
      }
    }

    // 4. Firefighting Rescue Helicopter Approach, Water Hover & Exit (Scene 06 & 08)
    assets.heli.root.visible = story.heliActive;
    if (story.heliActive) {
      let hx = 14.5;
      let hy = 35;
      let hz = 74;
      let pitch = 0;
      let yaw = -Math.PI * 0.65;
      let roll = 0;

      if (t < 31.3) {
        // Fast low banking sweep clear above mountain pines
        const u = Math.min(1, (t - 28.5) / 2.8);
        const e = u * (2 - u);
        hx = 95 + (14.5 - 95) * e;
        hz = 10 + (75.0 - 10) * e;
        hy = sampleTerrainHeight(hx, hz) + (44 - 8 * e);
        pitch = 0.14 * (1 - e * 0.6);
        roll = 0.18 * Math.sin(u * Math.PI);
        yaw = Math.atan2(14.5 - 95, 75 - 10);
      } else if (t < 35.0) {
        // Hover clear above dense crowns & release deluge over burning forest
        const u = (t - 31.3) / 3.7;
        hx = 14.5 - u * 3.0;
        hz = 75.0 - u * 4.0;
        hy = sampleTerrainHeight(hx, hz) + 36.0 + Math.sin(t * 2.2) * 0.45;
        pitch = 0.03;
        roll = 0.04;
        yaw = -Math.PI * 0.55 - u * 0.25;
      } else {
        // Smooth pull-away climb clear of Scene 07 trucks -> distant patrol at Scene 08
        const u = Math.min(1, (t - 35.0) / 9.0);
        hx = 11.5 - u * 75;
        hz = 71.0 - u * 130;
        hy = sampleTerrainHeight(hx, hz) + 38 + u * 32;
        pitch = 0.11;
        roll = -0.14 * Math.sin(u * Math.PI);
        yaw = Math.atan2(-75, -130);
      }

      assets.heli.root.position.set(hx, hy, hz);
      assets.heli.root.rotation.set(pitch, yaw, roll);
      heliPosRef.current.set(hx, hy, hz);

      assets.heli.mainRotorGroup.rotation.y += delta * 34;
      assets.heli.tailRotorGroup.rotation.x += delta * 52;
      assets.heli.bucketRigGroup.rotation.x = -pitch * 0.65 - (story.waterDropT > 0 ? 0.12 : 0.25);
    }

    // 5. Emergency Fire Engine Convoy & Ground Firefighters (Scene 07 & 08)
    const trucksVisible = t >= 34.4;
    assets.truck1.root.visible = trucksVisible;
    assets.truck2.root.visible = trucksVisible;

    if (trucksVisible) {
      const p1 = truck1RoadCurve.getPoint(story.truckArrivalT);
      const a1 = truck1RoadCurve.getPoint(Math.min(1, story.truckArrivalT + 0.02));
      p1.y = sampleTerrainHeight(p1.x, p1.z);
      assets.truck1.root.position.copy(p1);
      assets.truck1.root.lookAt(a1.x, sampleTerrainHeight(a1.x, a1.z), a1.z);

      const p2 = truck2RoadCurve.getPoint(Math.max(0, story.truckArrivalT * 0.96));
      const a2 = truck2RoadCurve.getPoint(Math.min(1, story.truckArrivalT * 0.96 + 0.02));
      p2.y = sampleTerrainHeight(p2.x, p2.z);
      assets.truck2.root.position.copy(p2);
      assets.truck2.root.lookAt(a2.x, sampleTerrainHeight(a2.x, a2.z), a2.z);

      for (const w of assets.truck1.wheels) w.rotation.x = story.truckArrivalT * 52;
      for (const w of assets.truck2.wheels) w.rotation.x = story.truckArrivalT * 52;

      // Strobe red/blue roof beacons alternately
      const strobe = Math.sin(t * 14) > 0;
      assets.truck1.beaconRedMat.emissiveIntensity = strobe ? 3.2 : 0.2;
      assets.truck1.beaconBlueMat.emissiveIntensity = strobe ? 0.2 : 3.2;
      assets.truck2.beaconRedMat.emissiveIntensity = strobe ? 0.2 : 3.2;
      assets.truck2.beaconBlueMat.emissiveIntensity = strobe ? 3.2 : 0.2;

      if (beaconLightRef.current) {
        beaconLightRef.current.position.set(p1.x, p1.y + 4.2, p1.z);
        beaconLightRef.current.color.set(strobe ? '#ef4444' : '#3b82f6');
        beaconLightRef.current.intensity = 5.5;
      }
    } else if (beaconLightRef.current) {
      beaconLightRef.current.intensity = 0;
    }

    // 6. Ground Firefighters aiming hoses into edge fire
    const crewsVis = story.groundCrewsActive;
    const crewSpots: Array<[number, number]> = [
      [-1.0, 93.0],
      [2.0, 91.8],
      [5.0, 93.0],
    ];
    const sprayTargets: Array<[number, number]> = [
      [10.5, 80.5],
      [14.0, 77.5],
      [17.5, 81.5],
    ];
    assets.hoseMeshes.forEach((h) => {
      h.visible = crewsVis;
    });

    assets.firefighters.forEach((ff, idx) => {
      ff.root.visible = crewsVis;
      if (!crewsVis) return;
      const [fx, fz] = crewSpots[idx];
      const [tx, tz] = sprayTargets[idx];
      const fy = sampleTerrainHeight(fx, fz);
      const ty = sampleTerrainHeight(tx, tz) + 1.8;
      ff.root.position.set(fx, fy, fz);
      ff.root.lookAt(tx, fy, tz);
      animateHumanRig(ff, 'firefighter_hose', t + idx * 0.4);

      hoseOriginsRef.current[idx].set(fx + 0.15, fy + 1.05, fz - 0.3);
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

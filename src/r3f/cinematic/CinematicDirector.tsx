'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { cinematicLights } from './PersistentCinematicLights';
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
import { worldToGrid } from '@/lib/worldGrid';
import { useCinematicStore } from '@/store/cinematicStore';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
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
  resetCinematicFireSync,
  scrubRealSimulationToTime,
  startLiveCinematicFire,
} from './realFireSync';
import {
  CAMPFIRE_POS,
  EMBER_LANDING_POS,
  evaluateCinematicCamera,
  evaluateCinematicStory,
  PICNIC_CENTER_X,
  PICNIC_CENTER_Z,
  SUV_ARRIVE_CURVE,
  SUV_DEPART_CURVE,
  SUV_PARK_YAW,
  SUV_REVERSE_CURVE,
  SUV_TIMES,
  type CinematicStoryState,
} from './timeline';
import { applyBlanket, FamilyChoreography } from './familyChoreography';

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
  family: FamilyChoreography;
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
  useEffect(() => {
    beaconLightRef.current = cinematicLights.beacon;
    return () => {
      beaconLightRef.current = null;
    };
  }, []);

  // Rolling odometer state & live simulation sync guards
  const prevCarPosRef = useRef<Vector3 | null>(null);
  const carRollAngleRef = useRef<number>(0);
  const prevTruckPosRef = useRef<[Vector3 | null, Vector3 | null]>([null, null]);
  const truckRollAngleRef = useRef<[number, number]>([0, 0]);
  const lastElapsedRef = useRef<number>(0);
  const liveFireStartedRef = useRef<boolean>(false);
  const heliDropDispatchedRef = useRef<boolean>(false);
  const lastHoseSuppressRef = useRef<number>(0);
  const dryGrassBaseCol = useMemo(() => new Color('#c29b45'), []);
  const dryGrassScorchCol = useMemo(() => new Color('#633b14'), []);
  const dryGrassCharCol = useMemo(() => new Color('#191512'), []);
  const carYawRef = useRef<number>(SUV_PARK_YAW);
  const lastFamilyTRef = useRef<number>(0);
  const scratchDir1 = useMemo(() => new Vector3(), []);
  const scratchDir2 = useMemo(() => new Vector3(), []);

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
    lastElapsedRef.current = 0;
    liveFireStartedRef.current = false;
    heliDropDispatchedRef.current = false;
    lastHoseSuppressRef.current = 0;
    resetCinematicFireSync();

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

      const family = new FamilyChoreography(camp, roster);
      stageRef.current = { camp, fleet, roster, hoseMeshes, hoseMat, family };
      if (process.env.NODE_ENV === 'development') {
        (window as unknown as { __cinematicStage?: unknown }).__cinematicStage = stageRef.current;
      }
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

    // Dev-only inspection hooks: freeze time / override the camera
    const dbg =
      process.env.NODE_ENV === 'development'
        ? (window as unknown as {
            __cineFreeze?: number;
            __cineCam?: { pos: [number, number, number]; target: [number, number, number] };
          })
        : null;
    if (dbg && typeof dbg.__cineFreeze === 'number') store.setElapsedSec(dbg.__cineFreeze);
    else store.tickIntro(delta);
    const { elapsedSec: t, isMuted, volume } = useCinematicStore.getState();
    const jumpDetected = Math.abs(t - lastElapsedRef.current) > 1.8;
    lastElapsedRef.current = t;
    elapsedRef.current = t;
    const story = evaluateCinematicStory(t);
    storyRef.current = story;

    // 0. Synchronize Real FireSimulationEngine (Web Worker in live playback, deterministic scrub on seek)
    if (jumpDetected) {
      scrubRealSimulationToTime(t);
      liveFireStartedRef.current = t >= 105.5;
      heliDropDispatchedRef.current = t >= 164.0;
    } else if (t >= 105.5 && !liveFireStartedRef.current) {
      liveFireStartedRef.current = true;
      startLiveCinematicFire();
    } else if (t < 105.0 && liveFireStartedRef.current) {
      liveFireStartedRef.current = false;
      heliDropDispatchedRef.current = false;
      resetCinematicFireSync();
    }

    // 1. Always update smooth drone/crane/tracking camera
    const camPose = evaluateCinematicCamera(t);
    const camOverride = dbg?.__cineCam;
    camera.position.set(...(camOverride ? camOverride.pos : camPose.pos));
    camera.lookAt(...(camOverride ? camOverride.target : camPose.target));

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

    const { camp, fleet, roster, hoseMeshes, family } = stage;

    // 3. Family SUV: forward arrival -> reverse into the spot -> park -> leave
    fleet.suv.root.visible = story.suvVisible;
    {
      const T = SUV_TIMES;
      let curve = SUV_DEPART_CURVE;
      let u = 0;
      let reversing = false;
      let moving = false;
      let parkBlend = 1; // 1 = use the exact parked heading
      if (t < T.arriveEnd + 0.25) {
        curve = SUV_ARRIVE_CURVE;
        const k = smooth((t - T.arriveStart) / (T.arriveEnd - T.arriveStart));
        u = 1 - Math.pow(1 - k, 1.6); // decelerate to a stop
        moving = k > 0 && k < 1;
        parkBlend = 0;
      } else if (t < T.reverseEnd) {
        curve = SUV_REVERSE_CURVE;
        u = smooth((t - T.reverseStart) / (T.reverseEnd - T.reverseStart));
        reversing = true;
        moving = u > 0 && u < 1;
        parkBlend = smooth((u - 0.8) / 0.2);
      } else if (t >= T.departStart) {
        u = Math.pow(smooth((t - T.departStart) / (T.departEnd - T.departStart)), 1.35);
        moving = u > 0;
        parkBlend = 0;
      }
      const p = curve.getPoint(u);
      p.y = sampleTerrainHeight(p.x, p.z);
      const dirU = reversing ? Math.max(0, u - 0.02) : Math.min(1, u + 0.02);
      const pa = curve.getPoint(dirU);
      let yaw = Math.atan2(pa.x - p.x, pa.z - p.z);
      if (reversing) yaw += Math.PI; // nose points away from the direction of travel
      if (Math.hypot(pa.x - p.x, pa.z - p.z) < 1e-4) yaw = carYawRef.current;
      if (parkBlend > 0) {
        let d = SUV_PARK_YAW - yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        yaw += d * parkBlend;
      }
      carYawRef.current = yaw;
      fleet.suv.root.position.copy(p);
      const ax = p.x + Math.sin(yaw);
      const az = p.z + Math.cos(yaw);
      fleet.suv.root.lookAt(ax, sampleTerrainHeight(ax, az), az);

      const pNext = curve.getPoint(reversing ? Math.max(0, u - 0.06) : Math.min(1, u + 0.06));
      const dir1 = scratchDir1.subVectors(pa, p).normalize();
      const dir2 = scratchDir2.subVectors(pNext, pa).normalize();
      const steerYaw = moving
        ? Math.max(-0.38, Math.min(0.38, (dir1.x * dir2.z - dir1.z * dir2.x) * -3.5 * (reversing ? -1 : 1)))
        : 0;
      for (const pivot of fleet.suv.frontSteerPivots) pivot.rotation.y = steerYaw;

      // Wheels roll with the real distance travelled (backwards when reversing)
      if (prevCarPosRef.current) {
        const dist = p.distanceTo(prevCarPosRef.current);
        if (dist < 4.0) carRollAngleRef.current += (reversing ? -dist : dist) / fleet.suv.wheelRadius;
      } else {
        prevCarPosRef.current = new Vector3();
      }
      prevCarPosRef.current.copy(p);
      for (const wg of fleet.suv.wheelRollGroups) wg.rotation.x = carRollAngleRef.current;

      const doors = family.doors(t);
      const ang = FamilyChoreography.doorAngle;
      if (fleet.suv.doorPivots.fl) fleet.suv.doorPivots.fl.rotation.y = ang(doors.FL);
      if (fleet.suv.doorPivots.rl) fleet.suv.doorPivots.rl.rotation.y = ang(doors.RL);
      if (fleet.suv.doorPivots.fr) fleet.suv.doorPivots.fr.rotation.y = -ang(doors.FR);
      if (fleet.suv.doorPivots.rr) fleet.suv.doorPivots.rr.rotation.y = -ang(doors.RR);
      if (fleet.suv.tailgatePivot) fleet.suv.tailgatePivot.rotation.x = -1.12 * doors.tailgate;

      const boardingLights = t >= 73.0 && t < 76.2;
      fleet.suv.headLightMat.emissiveIntensity = moving ? 2.1 : 0.2;
      fleet.suv.tailLightMat.emissiveIntensity = reversing && moving ? 2.6 : boardingLights ? 2.4 : moving ? 1.1 : 0.3;

      const dep = (t - T.departStart) / 3.5;
      fleet.suv.chassisTiltGroup.rotation.x = dep > 0 && dep < 1 ? -0.025 * Math.sin(dep * Math.PI) : 0;
    }

    // 4. Fire pit, grill, meat & cooler lid
    camp.bbqCoalMat.emissiveIntensity = 1.45 * Math.min(story.campfireLevel, smooth((t - 52.2) / 2.4));
    camp.meatGroup.visible = story.bbqActiveT > 0.05;
    if (camp.bbqLidPivot) camp.bbqLidPivot.rotation.x = -0.95;
    if (camp.coolerLidPivot) {
      camp.coolerLidPivot.rotation.x = -0.88 * Math.min(1, story.bbqActiveT * 0.7);
    }
    // Day picnic: no tent (it used to grow out of the ground from scale 0)
    camp.tentGroup.visible = false;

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

    // 5. Family, their belongings and the picnic blanket (hand-to-hand, no flying props)
    applyBlanket(camp, family.blanketOpen(t));
    family.update(t, delta, jumpDetected || t - lastFamilyTRef.current < 0, fleet.suv.root, story.suvVisible);
    lastFamilyTRef.current = t;

    // 7. Aerodynamic Firefighting Helicopter Flight, Centered Rotor Spin & Pendulum Bucket
    fleet.heli.root.visible = story.heliActive;
    if (story.heliActive) {
      let hx = 14.5;
      let hy = 36.0;
      let hz = 74.0;
      let pitch = 0;
      let yaw = -Math.PI * 0.65;
      let roll = 0;

      if (t < 161.5) {
        const u = Math.min(1, Math.max(0, (t - 157.0) / 4.5));
        const e = u * (2 - u);
        hx = lerp(95, 14.5, e);
        hz = lerp(10, 75.0, e);
        hy = sampleTerrainHeight(hx, hz) + lerp(44, 34.0, e);
        pitch = 0.14 * (1 - e * 0.65);
        roll = 0.2 * Math.sin(u * Math.PI);
        yaw = Math.atan2(14.5 - 95, 75 - 10);
      } else if (t < 167.0) {
        const u = (t - 161.5) / 5.5;
        hx = 14.5 - u * 3.0;
        hz = 75.0 - u * 4.0;
        hy = sampleTerrainHeight(hx, hz) + 34.0 + Math.sin(t * 2.2) * 0.42;
        pitch = 0.025;
        roll = 0.04;
        yaw = -Math.PI * 0.55 - u * 0.22;

        if (story.waterDropT >= 0.32 && !heliDropDispatchedRef.current && !jumpDetected) {
          heliDropDispatchedRef.current = true;
          const g = worldToGrid(hx, hz);
          useSimulationStore.getState().enqueueWaterSuppress(g.col, g.row, 5, 0.92);
          fireRuntimeState.pushWaterBurst(hx, sampleTerrainHeight(hx, hz), hz, 12.0);
        }
      } else {
        const u = Math.min(1, (t - 167.0) / 15.0);
        hx = 11.5 - u * 75;
        hz = 71.0 - u * 130;
        hy = sampleTerrainHeight(hx, hz) + 36 + u * 32;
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

    // 8. Euro Fire Engine Convoy Driving, Cab Doors & Ground Crew Hose Deployment
    const trucksVisible = t >= 144.0 && t < 194.0;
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
      const updateTruckRoll = (idx: 0 | 1, curPos: Vector3, wheels: Object3D[], r: number) => {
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

      const truckDoorSwing = 0.95 * story.truckDoorsOpenT;
      for (const tr of [fleet.truck1, fleet.truck2]) {
        if (tr.doorPivots.fl) tr.doorPivots.fl.rotation.y = truckDoorSwing;
        if (tr.doorPivots.rl) tr.doorPivots.rl.rotation.y = truckDoorSwing;
        if (tr.doorPivots.fr) tr.doorPivots.fr.rotation.y = -truckDoorSwing;
        if (tr.doorPivots.rr) tr.doorPivots.rr.rotation.y = -truckDoorSwing;
      }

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
      h.visible = crewsVis && story.crewAdvanceT > 0.72 && story.crewInspectT < 0.25;
    });

    if (crewsVis && story.hoseStreamLevel > 0.25 && !jumpDetected && t - lastHoseSuppressRef.current > 0.45) {
      lastHoseSuppressRef.current = t;
      for (const [tx, tz] of sprayTargets) {
        const g = worldToGrid(tx, tz);
        useSimulationStore.getState().enqueueWaterSuppress(g.col, g.row, 2, 0.48);
        fireRuntimeState.pushWaterBurst(tx, sampleTerrainHeight(tx, tz), tz, 4.5);
      }
    }

    roster.firefighters.forEach((ff, idx) => {
      ff.root.visible = crewsVis;
      if (!crewsVis) return;

      const adv = smooth(story.crewAdvanceT);
      const insp = smooth(story.crewInspectT);
      const baseX = lerp(crewStartSpots[idx][0], crewFinalSpots[idx][0], adv);
      const baseZ = lerp(crewStartSpots[idx][1], crewFinalSpots[idx][1], adv);
      const fx = lerp(baseX, sprayTargets[idx][0] - 2.0, insp * 0.45);
      const fz = lerp(baseZ, sprayTargets[idx][1] + 3.5, insp * 0.45);
      const [tx, tz] = sprayTargets[idx];
      const fy = sampleTerrainHeight(fx, fz);
      const ty = sampleTerrainHeight(tx, tz) + 1.8;

      ff.root.position.set(fx, fy, fz);
      ff.root.lookAt(tx, fy, tz);
      const pose =
        adv < 0.96
          ? 'firefighter_advance'
          : insp > 0.12
          ? 'inspect'
          : 'firefighter_hose';
      animateHumanRig(ff, pose, t + idx * 0.4);

      ff.root.updateMatrixWorld(true);
      ff.handMountR.getWorldPosition(hoseOriginsRef.current[idx]);
      hoseTargetsRef.current[idx].set(tx, ty, tz);
    });
  });

  if (status !== 'PLAYING') return null;

  return (
    <group name="cinematic-intro-stage">
      <group ref={stageGroupRef} />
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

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
  TubeGeometry,
  Vector3,
  Box3,
} from 'three';
import {
  STATION_POS,
  STATION_YAW_RAD,
  sampleTerrainHeight,
} from '@/r3f/environment/terrainMath';
import { worldToGrid } from '@/lib/worldGrid';
import {
  CINEMATIC_TOTAL_DURATION,
  useCinematicStore,
} from '@/store/cinematicStore';
import { useForestInitStore } from '@/store/forestInitStore';
import { compileObjectAsync, warmDrawBelowGround } from '@/r3f/environment/asyncShaderCompile';
import { TERRAIN_SEGMENTS } from '@/r3f/environment/ForestTerrain';
import { scenePointLights } from '@/r3f/environment/ScenePointLightRig';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import { loadCinematicGLTF } from './assets/assetLoader';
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
import {
  loadMountainStation,
  type MountainStationAssembly,
} from './assets/stationModels';
import {
  disposeWildlifeEnsemble,
  loadWildlifeEnsemble,
  resetWildlifeMixers,
  updateWildlifeActorAnim,
  WILDLIFE_MODEL_URLS,
  type WildlifeEnsemble,
} from './assets/wildlifeModels';
import { evaluateFamilyNavigation } from './characterNavigation';
import { evaluateWildlifeSystem } from './wildlifeBehavior';
import {
  CinematicAudioEngine,
  type CinematicAudioMotionCues,
} from './cinematicAudio';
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
  evaluateHelicopterPose,
  PICNIC_CENTER_X,
  PICNIC_CENTER_Z,
  SUV_PARKED_POS,
  type CinematicStoryState,
} from './timeline';

function disposeHierarchy(root: Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as Mesh;
    if (mesh.geometry && !mesh.geometry.userData.__sharedGltfGeometry) {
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
  station: MountainStationAssembly | null;
  wildlife: WildlifeEnsemble | null;
  hoseMeshes: Mesh[];
  hoseMat: MeshStandardMaterial;
}

export const CinematicDirector: React.FC = () => {
  const status = useCinematicStore((s) => s.status);
  const forestReady = useForestInitStore((s) => s.phase === 'ready');
  const { camera, gl, scene } = useThree();

  const stageGroupRef = useRef<Group | null>(null);
  const roadMeshRef = useRef<Mesh | null>(null);
  const stageRef = useRef<MountedStageAssets | null>(null);
  const audioRef = useRef<CinematicAudioEngine | null>(null);

  const elapsedRef = useRef<number>(0);
  const storyRef = useRef<CinematicStoryState>(evaluateCinematicStory(0));
  const heliPosRef = useRef<Vector3>(new Vector3(14, 36, 74));
  const prevHeliPosRef = useRef<Vector3>(new Vector3(95, 44, 10));
  const heliSpeedRatioRef = useRef<number>(0);
  const chaseDirRef = useRef<Vector3>(new Vector3(-0.6, 0, -0.8));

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

  // Rolling odometer state & live simulation sync guards
  const prevCarPosRef = useRef<Vector3 | null>(null);
  const carRollAngleRef = useRef<number>(0);
  const prevTruckPosRef = useRef<[Vector3 | null, Vector3 | null]>([null, null]);
  const truckRollAngleRef = useRef<[number, number]>([0, 0]);
  const lastElapsedRef = useRef<number>(0);
  const lastStoreSyncMsRef = useRef<number>(0);
  const lastSyncedStoreSecRef = useRef<number>(0);
  const liveFireStartedRef = useRef<boolean>(false);
  const heliDropCountRef = useRef<number>(0);
  const aftermathExtinguishedRef = useRef<boolean>(false);
  const lastHoseSuppressRef = useRef<number>(0);
  const prevFfPosRef = useRef<Array<[number, number] | null>>([null, null, null]);
  const frameTickRef = useRef<number>(0);
  const scratchWildPos = useMemo(() => new Vector3(), []);
  const audioCuesRef = useRef<CinematicAudioMotionCues>({
    suvSpeedMps: 0,
    truckSpeedMps: 0,
    familyWalkingCount: 0,
    crewWalkingCount: 0,
    picnicHandling: false,
    heliRotorRPM: 0,
    birdFlushActive: false,
    wildlifeFleeIntensity: 0,
    peacefulWildlifeNearby: false,
  });
  const dryGrassBaseCol = useMemo(() => new Color('#c29b45'), []);
  const dryGrassScorchCol = useMemo(() => new Color('#633b14'), []);
  const dryGrassCharCol = useMemo(() => new Color('#191512'), []);
  const scratchDir1 = useMemo(() => new Vector3(), []);
  const scratchDir2 = useMemo(() => new Vector3(), []);
  const scratchAheadOut = useMemo(() => new Vector3(), []);
  const scratchHandPos = useMemo(() => new Vector3(), []);
  const scratchRightVec = useMemo(() => new Vector3(), []);
  const scratchFwdVec = useMemo(() => new Vector3(), []);

  // Arrival & 3-point K-turn SUV curves following terrain-grounded dirt track seamlessly
  const suvArriveCurve = useMemo(
    () =>
      new CatmullRomCurve3([
        new Vector3(-36.0, 0, 185.0),
        new Vector3(-25.0, 0, 149.0),
        new Vector3(-16.5, 0, 124.0),
        new Vector3(-9.6, 0, 106.4),
        new Vector3(SUV_PARKED_POS[0], 0, SUV_PARKED_POS[2]),
      ]),
    []
  );

  const suvReverseCurve = useMemo(
    () =>
      new CatmullRomCurve3([
        new Vector3(SUV_PARKED_POS[0], 0, SUV_PARKED_POS[2]),
        new Vector3(-9.6, 0, 106.4),
        new Vector3(-7.8, 0, 109.8),
        new Vector3(-5.0, 0, 111.4),
      ]),
    []
  );

  const suvExitCurve = useMemo(
    () =>
      new CatmullRomCurve3([
        new Vector3(-5.0, 0, 111.4),
        new Vector3(-8.6, 0, 109.5),
        new Vector3(-14.2, 0, 114.8),
        new Vector3(-19.2, 0, 128.5),
        new Vector3(-25.5, 0, 149.0),
        new Vector3(-36.0, 0, 185.0),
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
        new Vector3(-13.8, 0, 109.8),
      ]),
    []
  );

  useEffect(() => {
    if (status !== 'PLAYING') return;
    if (typeof window !== 'undefined') {
      (window as unknown as { __CINEMATIC_STAGE_READY?: boolean }).__CINEMATIC_STAGE_READY = false;
    }
    const urls = [
      '/models/mountain_station.glb',
      '/models/family_suv.glb',
      '/models/fire_engine.glb',
      '/models/helicopter.gltf',
      '/models/bambi_bucket.glb',
      '/models/father.glb',
      '/models/mother.glb',
      '/models/son.glb',
      '/models/daughter.glb',
      '/models/firefighter.glb',
      ...WILDLIFE_MODEL_URLS,
    ];
    urls.forEach((u) => {
      void loadCinematicGLTF(u);
    });
  }, [status]);

  useEffect(() => {
    if (status !== 'PLAYING' || !forestReady) return;
    const group = stageGroupRef.current;
    if (!group) return;

    let cancelled = false;
    prevCarPosRef.current = null;
    carRollAngleRef.current = 0;
    prevTruckPosRef.current = [null, null];
    truckRollAngleRef.current = [0, 0];
    lastElapsedRef.current = 0;
    elapsedRef.current = 0;
    lastStoreSyncMsRef.current = 0;
    lastSyncedStoreSecRef.current = 0;
    liveFireStartedRef.current = false;
    heliDropCountRef.current = 0;
    aftermathExtinguishedRef.current = false;
    lastHoseSuppressRef.current = 0;
    resetCinematicFireSync();

    // Mount dirt road immediately (hidden until async shader compile completes)
    const terrainSegs = TERRAIN_SEGMENTS[useSimulationStore.getState().qualityPreset];
    const roadGeo = buildDirtRoadGeometry(terrainSegs);
    const roadMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const roadMesh = new Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    roadMesh.visible = false;
    roadMeshRef.current = roadMesh;
    group.add(roadMesh);

    const audio = new CinematicAudioEngine();
    audioRef.current = audio;

    // Position camera cleanly at t=0 immediately
    const initCam = evaluateCinematicCamera(0);
    camera.position.set(...initCam.pos);
    camera.lookAt(...initCam.target);

    // Staggered asset loading + KHR_parallel_shader_compile warmup across waves
    const yieldMs = (ms: number) =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      });

    void (async () => {
      await compileObjectAsync(gl, roadMesh, camera, scene);
      if (cancelled || !group) return;
      roadMesh.visible = true;

      await yieldMs(120);
      if (cancelled || !group) return;

      const camp = await buildCampSiteAssembly(
        PICNIC_CENTER_X,
        PICNIC_CENTER_Z,
        CAMPFIRE_POS[0],
        CAMPFIRE_POS[2],
        EMBER_LANDING_POS[0],
        EMBER_LANDING_POS[2]
      );
      if (!cancelled && group) {
        await compileObjectAsync(gl, camp.root, camera, scene);
      }
      if (cancelled || !group) {
        disposeHierarchy(camp.root);
        camp.blanketTex.dispose();
        return;
      }

      await yieldMs(90);
      if (cancelled || !group) {
        disposeHierarchy(camp.root);
        camp.blanketTex.dispose();
        return;
      }

      const roster = await loadAllCharacterRigs();
      if (roster && !cancelled && group) {
        await compileObjectAsync(gl, roster.father.root, camera, scene);
        await compileObjectAsync(gl, roster.mother.root, camera, scene);
        await compileObjectAsync(gl, roster.son.root, camera, scene);
        await compileObjectAsync(gl, roster.daughter.root, camera, scene);
        for (const ff of roster.firefighters) {
          if (cancelled) break;
          await compileObjectAsync(gl, ff.root, camera, scene);
        }
      }
      if (cancelled || !group || !roster) {
        disposeHierarchy(camp.root);
        camp.blanketTex.dispose();
        if (roster) {
          disposeHierarchy(roster.father.root);
          disposeHierarchy(roster.mother.root);
          disposeHierarchy(roster.son.root);
          disposeHierarchy(roster.daughter.root);
          roster.firefighters.forEach((f) => disposeHierarchy(f.root));
        }
        return;
      }

      await yieldMs(90);
      if (cancelled || !group) {
        disposeHierarchy(camp.root);
        camp.blanketTex.dispose();
        disposeHierarchy(roster.father.root);
        disposeHierarchy(roster.mother.root);
        disposeHierarchy(roster.son.root);
        disposeHierarchy(roster.daughter.root);
        roster.firefighters.forEach((f) => disposeHierarchy(f.root));
        return;
      }

      const [fleet, station, wildlife] = await Promise.all([
        loadAllVehicleFleet(),
        loadMountainStation(),
        loadWildlifeEnsemble(),
      ]);
      if (fleet && !cancelled && group) {
        await compileObjectAsync(gl, fleet.suv.root, camera, scene);
        await compileObjectAsync(gl, fleet.truck1.root, camera, scene);
        await compileObjectAsync(gl, fleet.truck2.root, camera, scene);
        await compileObjectAsync(gl, fleet.heli.root, camera, scene);
      }
      if (station && !cancelled && group) {
        const stY = sampleTerrainHeight(STATION_POS[0], STATION_POS[1]);
        station.root.position.set(STATION_POS[0], stY, STATION_POS[1]);
        station.root.rotation.y = STATION_YAW_RAD;
        station.root.visible = true;
        await compileObjectAsync(gl, station.root, camera, scene);
      }
      if (wildlife && !cancelled && group) {
        // Staggered representative shader compile (1 per species) avoids startup stalls
        const reps = [
          wildlife.stag,
          wildlife.does[0],
          wildlife.fox,
          wildlife.rabbits[0],
          wildlife.birds[0],
        ];
        for (const rep of reps) {
          if (rep && !cancelled) {
            await compileObjectAsync(gl, rep.root, camera, scene);
          }
        }
      }
      if (cancelled || !group || !fleet) {
        disposeHierarchy(camp.root);
        camp.blanketTex.dispose();
        disposeHierarchy(roster.father.root);
        disposeHierarchy(roster.mother.root);
        disposeHierarchy(roster.son.root);
        disposeHierarchy(roster.daughter.root);
        roster.firefighters.forEach((f) => disposeHierarchy(f.root));
        if (fleet) {
          disposeHierarchy(fleet.suv.root);
          disposeHierarchy(fleet.truck1.root);
          disposeHierarchy(fleet.truck2.root);
          disposeHierarchy(fleet.heli.root);
        }
        if (station) disposeHierarchy(station.root);
        if (wildlife) disposeWildlifeEnsemble(wildlife);
        return;
      }

      const hoseMat = new MeshStandardMaterial({ color: '#18181b', roughness: 0.72 });
      const ffFinalSpots: Array<[number, number]> = [
        [-1.0, 93.0],
        [2.0, 91.8],
        [5.0, 93.0],
      ];
      const ffSprayTargets: Array<[number, number]> = [
        [10.5, 80.5],
        [14.0, 77.5],
        [17.5, 81.5],
      ];
      const hoseMeshes: Mesh[] = [];
      for (let i = 0; i < roster.firefighters.length; i++) {
        const ff = roster.firefighters[i];
        const [fx, fz] = ffFinalSpots[i];
        const [sTx, sTz] = ffSprayTargets[i];
        const fy = sampleTerrainHeight(fx, fz);

        // Evaluate exact right-hand nozzle rear coupling world position in attack stance
        ff.root.position.set(fx, fy, fz);
        ff.root.lookAt(sTx, fy, sTz);
        animateHumanRig(ff, 'firefighter_hose', 170 + i * 0.4);
        ff.root.updateMatrixWorld(true);
        const couplingPos = new Vector3();
        (ff.nozzleHoseSocket ?? ff.handMountR).getWorldPosition(couplingPos);

        const tx = -9.8;
        const tz = 100.8;
        const dx = sTx - fx;
        const dz = sTz - fz;
        const dLen = Math.hypot(dx, dz) || 1;
        const fwdX = dx / dLen;
        const fwdZ = dz / dLen;
        const rightX = -fwdZ;
        const rightZ = fwdX;

        const midX = (tx + fx) * 0.5 + (i - 1) * 1.1;
        const midZ = (tz + fz) * 0.5 + 1.8;
        const heelX = fx - fwdX * 0.95 + rightX * 0.55;
        const heelZ = fz - fwdZ * 0.95 + rightZ * 0.55;
        const hipX = fx - fwdX * 0.22 + rightX * 0.42;
        const hipZ = fz - fwdZ * 0.22 + rightZ * 0.42;

        const curve = new CatmullRomCurve3([
          new Vector3(tx, sampleTerrainHeight(tx, tz) + 0.9, tz),
          new Vector3(midX, sampleTerrainHeight(midX, midZ) + 0.06, midZ),
          new Vector3(heelX, sampleTerrainHeight(heelX, heelZ) + 0.05, heelZ),
          new Vector3(hipX, fy + 0.68, hipZ),
          couplingPos,
        ]);
        const hose = new Mesh(new TubeGeometry(curve, 28, 0.036, 7, false), hoseMat);
        hose.castShadow = true;
        hose.visible = false;
        hoseMeshes.push(hose);
        group.add(hose);
      }
      if (hoseMeshes[0]) {
        await compileObjectAsync(gl, hoseMeshes[0], camera, scene);
      }
      if (cancelled || !group) {
        hoseMeshes.forEach((h) => {
          group.remove(h);
          disposeHierarchy(h);
        });
        disposeHierarchy(camp.root);
        camp.blanketTex.dispose();
        disposeHierarchy(roster.father.root);
        disposeHierarchy(roster.mother.root);
        disposeHierarchy(roster.son.root);
        disposeHierarchy(roster.daughter.root);
        roster.firefighters.forEach((f) => disposeHierarchy(f.root));
        disposeHierarchy(fleet.suv.root);
        disposeHierarchy(fleet.truck1.root);
        disposeHierarchy(fleet.truck2.root);
        disposeHierarchy(fleet.heli.root);
        if (station) disposeHierarchy(station.root);
        if (wildlife) disposeWildlifeEnsemble(wildlife);
        return;
      }

      // Pre-upload each hidden model's GPU data one at a time (a couple of
      // frames each, drawn under the terrain) so its first on-screen frame
      // later in the film does not freeze the animation.
      const warmList: Object3D[] = [
        roster.father.root,
        roster.mother.root,
        roster.son.root,
        roster.daughter.root,
        ...roster.firefighters.map((f) => f.root),
        fleet.suv.root,
        fleet.truck1.root,
        fleet.truck2.root,
        fleet.heli.root,
        ...hoseMeshes.slice(0, 1),
      ];
      for (const obj of warmList) {
        if (cancelled) break;
        const hoseParent = obj.parent;
        if (hoseParent) hoseParent.remove(obj);
        await warmDrawBelowGround(
          obj,
          group,
          camera,
          sampleTerrainHeight(camera.position.x, camera.position.z)
        );
        if (hoseParent) hoseParent.add(obj);
      }

      // Keep off-act models hidden on mount so GPU never draws them during Act 1
      fleet.suv.root.visible = false;
      fleet.truck1.root.visible = false;
      fleet.truck2.root.visible = false;
      fleet.heli.root.visible = false;
      roster.father.root.visible = false;
      roster.mother.root.visible = false;
      roster.son.root.visible = false;
      roster.daughter.root.visible = false;

      group.add(camp.root);
      group.add(fleet.suv.root);
      group.add(fleet.truck1.root);
      group.add(fleet.truck2.root);
      group.add(fleet.heli.root);
      if (station) group.add(station.root);
      if (wildlife) {
        wildlife.all.forEach((w) => {
          w.root.visible = false;
          group.add(w.root);
        });
      }
      group.add(roster.father.root);
      group.add(roster.mother.root);
      group.add(roster.son.root);
      group.add(roster.daughter.root);
      roster.firefighters.forEach((f) => {
        f.root.visible = false;
        group.add(f.root);
      });

      stageRef.current = {
        camp,
        fleet,
        roster,
        station,
        wildlife,
        hoseMeshes,
        hoseMat,
      };
      if (typeof window !== 'undefined') {
        (window as unknown as { __CINEMATIC_STAGE_READY?: boolean }).__CINEMATIC_STAGE_READY = true;
      }
    })();

    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        (window as unknown as { __CINEMATIC_STAGE_READY?: boolean }).__CINEMATIC_STAGE_READY = false;
      }
      if (scenePointLights.beaconLight) {
        scenePointLights.beaconLight.intensity = 0;
      }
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
          ...(st.station ? [st.station.root] : []),
          st.roster.father.root,
          st.roster.mother.root,
          st.roster.son.root,
          st.roster.daughter.root,
          ...st.roster.firefighters.map((f) => f.root),
          ...(st.wildlife ? st.wildlife.all.map((w) => w.root) : []),
          ...st.hoseMeshes
        );
        disposeHierarchy(st.camp.root);
        st.camp.blanketTex.dispose();
        disposeHierarchy(st.fleet.suv.root);
        disposeHierarchy(st.fleet.truck1.root);
        disposeHierarchy(st.fleet.truck2.root);
        disposeHierarchy(st.fleet.heli.root);
        if (st.station) disposeHierarchy(st.station.root);
        if (st.wildlife) disposeWildlifeEnsemble(st.wildlife);
        disposeHierarchy(st.roster.father.root);
        disposeHierarchy(st.roster.mother.root);
        disposeHierarchy(st.roster.son.root);
        disposeHierarchy(st.roster.daughter.root);
        st.roster.firefighters.forEach((f) => disposeHierarchy(f.root));
        st.hoseMeshes.forEach((h) => disposeHierarchy(h));
      }
    };
  }, [status, forestReady, camera, gl, scene]);

  useFrame((_, delta) => {
    const store = useCinematicStore.getState();
    if (store.status !== 'PLAYING') return;

    // Gate cinematic timeline cleanly until Worker/incremental forest prerequisites are ready
    if (useForestInitStore.getState().phase !== 'ready') {
      const initPose = evaluateCinematicCamera(0);
      camera.position.set(...initPose.pos);
      camera.lookAt(...initPose.target);
      return;
    }

    // Detect external seek (cinematic:seek) without triggering 60Hz Zustand writes
    if (Math.abs(store.elapsedSec - lastSyncedStoreSecRef.current) > 0.25) {
      elapsedRef.current = store.elapsedSec;
      lastSyncedStoreSecRef.current = store.elapsedSec;
    } else {
      const clampedDt = Math.max(0, Math.min(0.08, delta));
      elapsedRef.current += clampedDt;
    }

    if (elapsedRef.current >= CINEMATIC_TOTAL_DURATION) {
      store.completeIntro();
      return;
    }

    const t = elapsedRef.current;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Throttle React overlay updates to 10Hz (every 100ms) instead of 60Hz
    if (nowMs - lastStoreSyncMsRef.current >= 100) {
      lastStoreSyncMsRef.current = nowMs;
      lastSyncedStoreSecRef.current = t;
      store.setElapsedSec(t);
    }

    const { isMuted, volume } = store;
    const jumpDetected = Math.abs(t - lastElapsedRef.current) > 1.8;
    lastElapsedRef.current = t;
    const story = evaluateCinematicStory(t);
    storyRef.current = story;

    // 0. Synchronize Real FireSimulationEngine (Web Worker in live playback, deterministic scrub on seek)
    if (jumpDetected) {
      prevCarPosRef.current = null;
      prevTruckPosRef.current = [null, null];
      prevFfPosRef.current = [null, null, null];
      scrubRealSimulationToTime(t);
      audioRef.current?.resetForSeek(t);
      if (stageRef.current?.wildlife) {
        resetWildlifeMixers(stageRef.current.wildlife, t);
      }
      liveFireStartedRef.current = t >= 105.5;
      heliDropCountRef.current = t >= 166.0 ? 3 : 0;
      aftermathExtinguishedRef.current = t >= 175.8;
    } else if (t >= 105.5 && !liveFireStartedRef.current) {
      liveFireStartedRef.current = true;
      startLiveCinematicFire();
    } else if (t < 105.0 && liveFireStartedRef.current) {
      liveFireStartedRef.current = false;
      heliDropCountRef.current = 0;
      aftermathExtinguishedRef.current = false;
      resetCinematicFireSync();
    }

    // Live playback Act 7 mop-up: extinguish any remaining active hotspots & pause worker cleanly
    if (!jumpDetected && t >= 175.8 && !aftermathExtinguishedRef.current && liveFireStartedRef.current) {
      aftermathExtinguishedRef.current = true;
      const simStore = useSimulationStore.getState();
      for (const c of fireRuntimeState.clusters) {
        const cg = worldToGrid(c.worldX, c.worldZ);
        simStore.enqueueWaterSuppress(cg.col, cg.row, 6, 1.0);
      }
      simStore.pauseSimulation();
    }

    // 1. Always update smooth drone/crane/tracking camera
    const camPose = evaluateCinematicCamera(t);
    // Helicopter sortie: blend the keyframed shot into a chase camera that
    // stays locked on the aircraft from liftoff through the water drop.
    const chaseW =
      Math.min(1, Math.max(0, (t - 156.5) / 2.0)) * (1 - Math.min(1, Math.max(0, (t - 167.8) / 2.2)));
    if (chaseW > 0) {
      const hp = evaluateHelicopterPose(t);
      const hPrev = evaluateHelicopterPose(t - 0.8);
      let dx = hp.pos[0] - hPrev.pos[0];
      let dz = hp.pos[2] - hPrev.pos[2];
      const len = Math.hypot(dx, dz);
      if (len > 0.05) {
        dx /= len;
        dz /= len;
        chaseDirRef.current.set(dx, 0, dz);
      } else {
        dx = chaseDirRef.current.x;
        dz = chaseDirRef.current.z;
      }
      const cx = hp.pos[0] - dx * 17 - dz * 8;
      const cz = hp.pos[2] - dz * 17 + dx * 8;
      const cy = Math.max(hp.pos[1] + 5.5, sampleTerrainHeight(cx, cz) + 4);
      const k = chaseW * chaseW * (3 - 2 * chaseW);
      camera.position.set(
        camPose.pos[0] + (cx - camPose.pos[0]) * k,
        camPose.pos[1] + (cy - camPose.pos[1]) * k,
        camPose.pos[2] + (cz - camPose.pos[2]) * k
      );
      camera.lookAt(
        camPose.target[0] + (hp.pos[0] - camPose.target[0]) * k,
        camPose.target[1] + (hp.pos[1] - 2.5 - camPose.target[1]) * k,
        camPose.target[2] + (hp.pos[2] - camPose.target[2]) * k
      );
    } else {
      camera.position.set(...camPose.pos);
      camera.lookAt(...camPose.target);
    }

    const frameDt = Math.max(1e-3, Math.min(0.08, delta));
    frameTickRef.current++;
    const cues = audioCuesRef.current;
    cues.suvSpeedMps = 0;
    cues.truckSpeedMps = 0;
    cues.familyWalkingCount = 0;
    cues.crewWalkingCount = 0;
    cues.picnicHandling = false;
    cues.heliRotorRPM = 0;
    cues.birdFlushActive = false;
    cues.wildlifeFleeIntensity = 0;
    cues.peacefulWildlifeNearby = false;

    const stage = stageRef.current;
    if (!stage) {
      audioRef.current?.update(
        t,
        story,
        camera.position,
        heliPosRef.current,
        isMuted,
        volume,
        cues
      );
      return;
    }

    const { camp, fleet, roster, station, wildlife, hoseMeshes } = stage;

    if (station) {
      station.towerBeaconMat.emissiveIntensity = story.stationDispatchActive
        ? Math.sin(t * 9.0) > 0
          ? 4.8
          : 0.8
        : 1.4 + Math.sin(t * 2.5) * 0.6;
      station.padBeaconMat.emissiveIntensity =
        story.stationDispatchActive || (t >= 153.0 && t <= 183.0) ? 3.2 : 0.7;
    }

    // 3. Campfire Coal Glow, Tent & Portable BBQ Visibility (only unpacked during Act 2-3!)
    camp.bbqCoalMat.emissiveIntensity = 1.45 * story.campfireLevel;
    camp.grillGroup.visible = story.setupStageT > 0.28 && story.familyDepartureT < 0.72;
    camp.meatGroup.visible = story.bbqActiveT > 0.05 && story.cleanupStageT < 0.35;
    if (camp.bbqLidPivot) {
      camp.bbqLidPivot.rotation.x = -0.95;
    }
    if (camp.coolerLidPivot) {
      camp.coolerLidPivot.rotation.x = -0.88 * Math.min(1, story.bbqActiveT * 0.7);
    }
    const setupVis = story.setupStageT > 0.05 && story.familyDepartureT < 0.98;
    const tentFold = story.cleanupStageT > 0.78 ? Math.max(0, 1 - (story.cleanupStageT - 0.78) / 0.18) : 1;
    camp.tentGroup.visible = story.setupStageT > 0.18 && story.cleanupStageT < 0.96;
    camp.tentGroup.scale.setScalar(
      Math.max(0.05, Math.min(1, story.setupStageT * 1.45) * tentFold)
    );
    if (!setupVis && story.carArrivalT < 0.5) {
      camp.coolerGroup.visible = false;
      camp.basketGroup.visible = false;
      camp.backpackGroup.visible = false;
      camp.backpackSmallGroup.visible = false;
    }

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

    // 4. Collectible Picnic Plates, Bottles, Pans, Pots -> Unpacked in Act 2, Packed in Act 3!
    for (const item of camp.collectibles) {
      if (story.setupStageT < 0.72 || t >= item.collectEndT) {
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
          lerp(item.restPos.y, target.y + 0.18, u) + Math.sin(u * Math.PI) * 0.14,
          lerp(item.restPos.z, target.z, u)
        );
        item.group.scale.setScalar(Math.max(0.12, 1 - u * 0.78));
      }
    }

    // Checkered picnic blanket unpacks in Act 2 and rolls cleanly into basket in Act 3!
    if (story.setupStageT < 0.1 || story.blanketFoldT >= 0.98) {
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

    const attachPropToSocket = (
      prop: Group,
      targetParent: Object3D,
      lx: number,
      ly: number,
      lz: number,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      if (prop.parent !== targetParent) {
        targetParent.add(prop);
      }
      prop.position.set(lx, ly, lz);
      prop.rotation.set(rx, ry, rz);
      prop.scale.setScalar(1);
    };

    const attachHangingPropToHand = (
      prop: Group,
      handMount: Object3D,
      carrierRoot: Object3D,
      dropY: number,
      outwardX: number
    ) => {
      if (prop.parent !== camp.root) {
        camp.root.add(prop);
      }
      carrierRoot.updateMatrixWorld(true);
      handMount.getWorldPosition(scratchHandPos);
      scratchRightVec.set(-1, 0, 0).applyQuaternion(carrierRoot.quaternion);
      scratchRightVec.y = 0;
      if (scratchRightVec.lengthSq() > 1e-5) scratchRightVec.normalize();
      scratchFwdVec.set(0, 0, 1).applyQuaternion(carrierRoot.quaternion);
      const carrierYaw = Math.atan2(scratchFwdVec.x, scratchFwdVec.z);
      // Hang the prop by its handle: its top edge sits in the fist instead
      // of a fixed drop that left it floating below the hand.
      if (prop.userData.handleTop === undefined) {
        prop.rotation.set(0, 0, 0);
        prop.position.set(0, 0, 0);
        prop.updateMatrixWorld(true);
        const box = new Box3().setFromObject(prop);
        const base = new Vector3();
        prop.getWorldPosition(base);
        prop.userData.handleTop = Number.isFinite(box.max.y) ? box.max.y - base.y : dropY;
      }
      const handleTop = prop.userData.handleTop as number;
      prop.position.set(
        scratchHandPos.x + scratchRightVec.x * outwardX * 0.25,
        scratchHandPos.y - handleTop + 0.03,
        scratchHandPos.z + scratchRightVec.z * outwardX * 0.25
      );
      prop.rotation.set(0, carrierYaw + Math.PI / 2, 0);
      prop.scale.setScalar(1);
    };

    if (famVis) {
      const matX = PICNIC_CENTER_X + 0.72;
      const matZ = PICNIC_CENTER_Z + 0.95;
      const coolerX = camp.tablePos[0] + 0.95;
      const coolerZ = camp.tablePos[2] + 0.52;
      const basketHomeX = matX - 0.55;
      const basketHomeZ = matZ - 0.25;
      const packX = matX + 0.82;
      const packZ = matZ + 0.4;
      const smallPackX = camp.tablePos[0] - 0.52;
      const smallPackZ = camp.tablePos[2] + 0.62;

      const nav = evaluateFamilyNavigation(t, story, camp.chairSeatPositions[0]);

      const applyCharacterNav = (
        rig: typeof roster.father,
        n: (typeof nav)['father']
      ) => {
        const y = sampleTerrainHeight(n.x, n.z);
        rig.root.position.set(n.x, y, n.z);
        rig.root.lookAt(n.lookX, y, n.lookZ);
        const isWalkingPose = n.pose === 'walk' || n.pose === 'carry_walk';
        animateHumanRig(rig, n.pose, n.stridePhase, n.reach, n.gaitBlend, isWalkingPose);
        if (isWalkingPose && n.speedMps > 0.25) {
          cues.familyWalkingCount = (cues.familyWalkingCount ?? 0) + 1;
        }
        if (n.pose === 'cleanup_reach') {
          cues.picnicHandling = true;
        }
      };

      applyCharacterNav(roster.father, nav.father);
      camp.coolerGroup.visible = dep < 0.88;
      if (nav.father.carryProp) {
        attachHangingPropToHand(camp.coolerGroup, roster.father.handMountR, roster.father.root, 0.42, 0.11);
      } else {
        attachPropToSocket(
          camp.coolerGroup,
          camp.root,
          coolerX,
          sampleTerrainHeight(coolerX, coolerZ),
          coolerZ
        );
      }

      applyCharacterNav(roster.mother, nav.mother);
      camp.basketGroup.visible = dep < 0.88;
      if (nav.mother.carryProp) {
        attachHangingPropToHand(camp.basketGroup, roster.mother.handMountR, roster.mother.root, 0.40, 0.10);
      } else {
        attachPropToSocket(
          camp.basketGroup,
          camp.root,
          basketHomeX,
          sampleTerrainHeight(basketHomeX, basketHomeZ),
          basketHomeZ
        );
      }

      applyCharacterNav(roster.son, nav.son);
      camp.backpackGroup.visible = dep < 0.88;
      if (nav.son.carryProp) {
        attachPropToSocket(camp.backpackGroup, roster.son.backMount, 0, -0.22, -0.17, 0, Math.PI, 0);
      } else {
        attachPropToSocket(
          camp.backpackGroup,
          camp.root,
          packX,
          sampleTerrainHeight(packX, packZ),
          packZ,
          0,
          -0.65,
          0
        );
      }

      applyCharacterNav(roster.daughter, nav.daughter);
      camp.backpackSmallGroup.visible = dep < 0.88;
      if (nav.daughter.carryProp) {
        attachPropToSocket(camp.backpackSmallGroup, roster.daughter.backMount, 0, -0.18, -0.15, 0, Math.PI, 0);
      } else {
        attachPropToSocket(
          camp.backpackSmallGroup,
          camp.root,
          smallPackX,
          sampleTerrainHeight(smallPackX, smallPackZ),
          smallPackZ,
          0,
          0.45,
          0
        );
      }
    } else {
      if (camp.coolerGroup.parent !== camp.root) camp.root.add(camp.coolerGroup);
      if (camp.basketGroup.parent !== camp.root) camp.root.add(camp.basketGroup);
      if (camp.backpackGroup.parent !== camp.root) camp.root.add(camp.backpackGroup);
      if (camp.backpackSmallGroup.parent !== camp.root) camp.root.add(camp.backpackSmallGroup);
      camp.coolerGroup.visible = false;
      camp.basketGroup.visible = false;
      camp.backpackGroup.visible = false;
      camp.backpackSmallGroup.visible = false;
    }

    // 6. Family SUV Arrival, Parking, Doors/Tailgate & 3-Point K-Turn Departure
    fleet.suv.root.visible = story.suvVisible;
    if (story.suvVisible) {
      let p: Vector3;
      let pAhead: Vector3;
      let pNextTurn: Vector3;
      let moving = false;
      let rollSign = 1;
      let steerOverride: number | null = null;

      if (story.carDepartureT > 0.002) {
        const depT = story.carDepartureT;
        if (depT < 0.36) {
          // Phase A: Smooth reverse arc backing to K-turn apex while steering tail right -> nose swings left
          const uRev = smooth(depT / 0.36);
          p = suvReverseCurve.getPoint(uRev);
          const pRevAhead = suvReverseCurve.getPoint(Math.min(1, uRev + 0.03));
          const pRevPrev = suvReverseCurve.getPoint(Math.max(0, uRev - 0.03));
          const tangentVec = uRev < 0.96
            ? scratchAheadOut.subVectors(pRevAhead, p)
            : scratchAheadOut.subVectors(p, pRevPrev);
          pAhead = scratchDir1.copy(p).sub(tangentVec);
          pNextTurn = pAhead;
          moving = true;
          rollSign = -1;
          steerOverride = lerp(-0.28, -0.36, Math.sin(uRev * Math.PI * 0.5));
        } else if (depT < 0.43) {
          // Phase B: Brief gear-shift stop at K-turn apex counter-steering wheels left for exit drive
          const shiftU = smooth((depT - 0.36) / 0.07);
          p = suvReverseCurve.getPoint(1);
          const pRevPrev = suvReverseCurve.getPoint(0.97);
          pAhead = scratchAheadOut.copy(p).multiplyScalar(2).sub(pRevPrev);
          pNextTurn = pAhead;
          moving = false;
          steerOverride = lerp(-0.36, 0.36, shiftU);
        } else {
          // Phase C: Smooth forward exit acceleration down dirt forest track
          const uFwd = Math.pow((depT - 0.43) / 0.57, 1.35);
          p = suvExitCurve.getPoint(uFwd);
          pAhead = suvExitCurve.getPoint(Math.min(1, uFwd + 0.025));
          pNextTurn = suvExitCurve.getPoint(Math.min(1, uFwd + 0.07));
          moving = true;
          rollSign = 1;
        }
      } else if (story.carArrivalT < 0.998) {
        const uIn = smooth(story.carArrivalT);
        p = suvArriveCurve.getPoint(uIn);
        pAhead = suvArriveCurve.getPoint(Math.min(1, uIn + 0.02));
        pNextTurn = suvArriveCurve.getPoint(Math.min(1, uIn + 0.06));
        moving = true;
        rollSign = 1;
      } else {
        // Parked facing North-Northeast along arrival heading — seamlessly matches reverse start!
        p = suvReverseCurve.getPoint(0);
        const pBack = suvReverseCurve.getPoint(0.03);
        pAhead = scratchAheadOut.copy(p).multiplyScalar(2).sub(pBack);
        pNextTurn = pAhead;
      }

      p.y = sampleTerrainHeight(p.x, p.z);
      fleet.suv.root.position.copy(p);
      fleet.suv.root.lookAt(pAhead.x, sampleTerrainHeight(pAhead.x, pAhead.z), pAhead.z);

      let steerYaw = 0;
      if (steerOverride !== null) {
        steerYaw = steerOverride;
      } else if (moving) {
        const dir1 = scratchDir1.subVectors(pAhead, p).normalize();
        const dir2 = scratchDir2.subVectors(pNextTurn, pAhead).normalize();
        steerYaw = Math.max(-0.38, Math.min(0.38, (dir1.x * dir2.z - dir1.z * dir2.x) * -3.5));
      }
      for (const pivot of fleet.suv.frontSteerPivots) {
        pivot.rotation.y = steerYaw;
      }

      if (prevCarPosRef.current) {
        const dist = p.distanceTo(prevCarPosRef.current);
        if (dist < 4.0) {
          carRollAngleRef.current += (dist / fleet.suv.wheelRadius) * rollSign;
          if (!jumpDetected && moving) {
            cues.suvSpeedMps = dist / frameDt;
          }
        }
      } else {
        prevCarPosRef.current = new Vector3();
      }
      prevCarPosRef.current.copy(p);
      for (const wg of fleet.suv.wheelRollGroups) {
        wg.rotation.x = carRollAngleRef.current;
      }

      const doorSwing = 0.88 * story.suvDoorsOpenT;
      if (fleet.suv.doorPivots.fl) fleet.suv.doorPivots.fl.rotation.y = doorSwing;
      if (fleet.suv.doorPivots.rl) fleet.suv.doorPivots.rl.rotation.y = doorSwing;
      if (fleet.suv.doorPivots.fr) fleet.suv.doorPivots.fr.rotation.y = -doorSwing;
      if (fleet.suv.doorPivots.rr) fleet.suv.doorPivots.rr.rotation.y = -doorSwing;
      if (fleet.suv.tailgatePivot) fleet.suv.tailgatePivot.rotation.x = -1.12 * story.suvTailgateOpenT;

      const boardingLights = t >= 73.0 && t < 76.2;
      const drivingLights = moving;
      fleet.suv.headLightMat.emissiveIntensity = drivingLights ? 2.1 : 0.2;
      fleet.suv.tailLightMat.emissiveIntensity = boardingLights
        ? 2.4
        : drivingLights
        ? 1.1
        : 0.3;

      const accelTilt =
        story.carDepartureT > 0.01 && story.carDepartureT < 0.35
          ? -0.025 * Math.sin((story.carDepartureT / 0.35) * Math.PI)
          : 0;
      fleet.suv.chassisTiltGroup.rotation.x = accelTilt;
    }

    // 7. Aerodynamic Firefighting Helicopter Flight (Mountain Helipad Origin), Spool & Empty-Tank Bucket
    const heliPose = evaluateHelicopterPose(t);
    fleet.heli.root.visible = heliPose.visible;
    cues.heliRotorRPM = heliPose.visible ? heliPose.rotorRPMScale : 0;
    if (heliPose.visible) {
      const [hx, hy, hz] = heliPose.pos;
      fleet.heli.root.position.set(hx, hy, hz);
      fleet.heli.root.rotation.set(heliPose.pitch, heliPose.yaw, heliPose.roll);
      heliPosRef.current.set(hx, hy, hz);
      prevHeliPosRef.current.copy(heliPosRef.current);
      heliSpeedRatioRef.current = heliPose.speedRatio;

      fleet.heli.mainRotorPivot.rotation.y += delta * 28 * heliPose.rotorRPMScale;
      fleet.heli.tailRotorPivot.rotation.x += delta * 54 * heliPose.rotorRPMScale;

      // Bambi bucket drains cleanly during drop [162.0..165.6s] and remains visibly empty afterward
      const wsObj = fleet.heli.waterSurfaceObj;
      if (wsObj) {
        wsObj.visible = story.bucketFillLevel > 0.02;
        wsObj.position.y = lerp(
          fleet.heli.waterFullY - 0.55,
          fleet.heli.waterFullY,
          story.bucketFillLevel
        );
        const surfScale = Math.max(0.28, Math.sqrt(story.bucketFillLevel));
        wsObj.scale.set(surfScale, 1, surfScale);
      }
      const dvObj = fleet.heli.dumpValveObj;
      if (dvObj) {
        const vs = 1 + story.dumpValveOpen * 0.22;
        dvObj.scale.set(vs, 1 + story.dumpValveOpen * 0.42, vs);
      }

      // Pendulum cable bucket hangs still on helipad and lags aerodynamically in flight
      fleet.heli.bucketRigGroup.rotation.x =
        -heliPose.pitch * 0.85 -
        heliSpeedRatioRef.current * 0.22 +
        Math.sin(t * 2.8) * 0.035 * heliPose.rotorRPMScale;
      fleet.heli.bucketRigGroup.rotation.z = -heliPose.roll * 0.55;

      // Dispatch 3 staggered live aerial drops targeting actual active fire clusters
      if (story.waterDropT > 0.01 && !jumpDetected) {
        const dropThresholds = [0.22, 0.5, 0.78];
        const nextDropIdx = heliDropCountRef.current;
        if (nextDropIdx < dropThresholds.length && story.waterDropT >= dropThresholds[nextDropIdx]) {
          heliDropCountRef.current = nextDropIdx + 1;
          const simStore = useSimulationStore.getState();
          const cluster =
            fireRuntimeState.clusters[
              nextDropIdx % Math.max(1, fireRuntimeState.clusters.length)
            ];
          const dropX = cluster ? cluster.worldX : hx;
          const dropZ = cluster ? cluster.worldZ : hz;
          const g = worldToGrid(dropX, dropZ);
          simStore.enqueueWaterSuppress(g.col, g.row, 5, 0.94);
          fireRuntimeState.pushWaterBurst(dropX, sampleTerrainHeight(dropX, dropZ), dropZ, 12.0);
        }
      }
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
          if (d < 4.0) {
            truckRollAngleRef.current[idx] += d / r;
            if (idx === 0 && !jumpDetected) {
              cues.truckSpeedMps = d / frameDt;
            }
          }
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

      if (scenePointLights.beaconLight) {
        scenePointLights.beaconLight.position.set(p1.x, p1.y + 4.2, p1.z);
        scenePointLights.beaconLight.color.set(strobe ? '#ef4444' : '#3b82f6');
        scenePointLights.beaconLight.intensity = 4.8;
      }
    } else if (scenePointLights.beaconLight) {
      scenePointLights.beaconLight.intensity = 0;
    }

    // 9. Rigged Firefighters Sprinting Out from BOTH Engines -> Hoses -> Inspect -> Board Back
    const crewsVis = story.groundCrewsActive;
    const crewStartSpots: Array<[number, number]> = [
      [-10.2, 102.2], // Exits Truck 1
      [-10.8, 104.2], // Exits Truck 1
      [-12.0, 108.4], // Exits Truck 2
    ];
    const crewFinalSpots: Array<[number, number]> = [
      [-2.5, 93.8],
      [-0.2, 94.8],
      [-4.4, 96.5],
    ];
    const sprayTargets: Array<[number, number]> = [
      [10.5, 80.5],
      [14.0, 77.5],
      [17.5, 81.5],
    ];

    // Show hoses ONLY when firefighters have arrived on the line & before mop-up inspection
    hoseMeshes.forEach((h) => {
      h.visible = crewsVis && story.crewAdvanceT >= 0.94 && story.crewInspectT < 0.15;
    });

    if (crewsVis && story.hoseStreamLevel > 0.25 && !jumpDetected && t - lastHoseSuppressRef.current > 0.45) {
      lastHoseSuppressRef.current = t;
      const simStore = useSimulationStore.getState();
      const liveClusters = fireRuntimeState.clusters.slice(0, 3);
      if (liveClusters.length > 0) {
        for (const c of liveClusters) {
          const g = worldToGrid(c.worldX, c.worldZ);
          simStore.enqueueWaterSuppress(g.col, g.row, 4, 0.85);
          fireRuntimeState.pushWaterBurst(c.worldX, sampleTerrainHeight(c.worldX, c.worldZ), c.worldZ, 5.5);
        }
      } else {
        for (const [tx, tz] of sprayTargets) {
          const g = worldToGrid(tx, tz);
          simStore.enqueueWaterSuppress(g.col, g.row, 3, 0.65);
          fireRuntimeState.pushWaterBurst(tx, sampleTerrainHeight(tx, tz), tz, 4.5);
        }
      }
    }

    roster.firefighters.forEach((ff, idx) => {
      ff.root.visible = crewsVis;
      if (!crewsVis) {
        prevFfPosRef.current[idx] = null;
        return;
      }

      const advRaw = Math.max(0, Math.min(1, (t - 154.4) / 8.0));
      const inspRaw = Math.max(0, Math.min(1, (t - 175.6) / 4.2));
      const boardRaw = Math.max(0, Math.min(1, (t - 180.0) / 8.6));
      const trap = (u: number, e = 0.14) => {
        const v = 1 / (1 - e);
        if (u <= e) {
          const s = u / e;
          return v * e * (s * s * s - 0.5 * s * s * s * s);
        }
        if (u >= 1 - e) {
          const s = (1 - u) / e;
          return 1 - v * e * (s * s * s - 0.5 * s * s * s * s);
        }
        return v * (u - 0.5 * e);
      };
      const adv = trap(advRaw);
      const insp = smooth(inspRaw);
      const board = trap(boardRaw);
      const [startX, startZ] = crewStartSpots[idx];
      const [finalX, finalZ] = crewFinalSpots[idx];
      const [tx, tz] = sprayTargets[idx];
      const dirLen = Math.max(1, Math.hypot(tx - finalX, tz - finalZ));
      const inspEndX = finalX + ((tx - finalX) / dirLen) * 1.6;
      const inspEndZ = finalZ + ((tz - finalZ) / dirLen) * 1.6;

      let fx: number;
      let fz: number;
      let lookX: number;
      let lookZ: number;
      let pose: 'firefighter_advance' | 'firefighter_hose' | 'inspect' | 'walk' | 'idle_watch';

      if (boardRaw > 0.005) {
        fx = lerp(inspEndX, startX, board);
        fz = lerp(inspEndZ, startZ, board);
        lookX = startX;
        lookZ = startZ;
        pose = boardRaw < 0.985 ? 'walk' : 'idle_watch';
      } else {
        const baseX = lerp(startX, finalX, adv);
        const baseZ = lerp(startZ, finalZ, adv);
        fx = lerp(baseX, inspEndX, insp);
        fz = lerp(baseZ, inspEndZ, insp);
        lookX = tx;
        lookZ = tz;
        pose =
          advRaw < 0.96
            ? 'firefighter_advance'
            : inspRaw > 0.04 && inspRaw < 0.92
            ? 'walk'
            : inspRaw >= 0.92
            ? 'inspect'
            : 'firefighter_hose';
      }

      const fy = sampleTerrainHeight(fx, fz);
      const ty = sampleTerrainHeight(tx, tz) + 1.8;

      const prevFf = prevFfPosRef.current[idx];
      let ffSpeedMps = 0;
      if (prevFf && !jumpDetected) {
        const stepDist = Math.hypot(fx - prevFf[0], fz - prevFf[1]);
        if (stepDist < 1.5) ffSpeedMps = stepDist / frameDt;
      } else if (pose === 'firefighter_advance') {
        ffSpeedMps = 1.9;
      } else if (pose === 'walk') {
        ffSpeedMps = 1.5;
      }
      if (!prevFfPosRef.current[idx]) {
        prevFfPosRef.current[idx] = [fx, fz];
      } else {
        prevFfPosRef.current[idx]![0] = fx;
        prevFfPosRef.current[idx]![1] = fz;
      }

      const advArcLen = Math.hypot(finalX - startX, finalZ - startZ);
      const inspArcLen = Math.hypot(inspEndX - finalX, inspEndZ - finalZ);
      const boardArcLen = Math.hypot(startX - inspEndX, startZ - inspEndZ);
      const ffWalkRad =
        idx * 0.55 +
        adv * advArcLen * ((Math.PI * 2) / 1.72) +
        insp * inspArcLen * ((Math.PI * 2) / 1.52) +
        board * boardArcLen * ((Math.PI * 2) / 1.52);

      const isFfMoving = pose === 'firefighter_advance' || pose === 'walk';
      const ffGaitBlend = isFfMoving ? smooth(ffSpeedMps / 0.75) : 0;
      if (isFfMoving && ffSpeedMps > 0.25) {
        cues.crewWalkingCount = (cues.crewWalkingCount ?? 0) + 1;
      }

      ff.root.position.set(fx, fy, fz);
      ff.root.lookAt(lookX, fy, lookZ);
      animateHumanRig(
        ff,
        pose,
        isFfMoving ? ffWalkRad : t + idx * 0.4,
        0,
        ffGaitBlend,
        isFfMoving
      );

      ff.root.updateMatrixWorld(true);
      (ff.nozzleTipSocket ?? ff.handMountR).getWorldPosition(hoseOriginsRef.current[idx]);
      hoseTargetsRef.current[idx].set(tx, ty, tz);
    });

    // 10. Wildlife Ecosystem with Distance-Based Shadow & Animation LOD
    const wildlifeState = evaluateWildlifeSystem(t, story);
    cues.birdFlushActive = wildlifeState.audio.birdFlushActive;
    cues.wildlifeFleeIntensity = wildlifeState.audio.wildlifeFleeIntensity;
    cues.peacefulWildlifeNearby = wildlifeState.audio.peacefulBirdsActive;

    if (wildlife) {
      const tickParity = frameTickRef.current % 2 === 0;
      for (let i = 0; i < wildlife.all.length; i++) {
        const actor = wildlife.all[i];
        const wf = wildlifeState.actors.find((a) => a.id === actor.id);
        if (!wf || !wf.visible) {
          actor.root.visible = false;
          continue;
        }
        scratchWildPos.set(wf.x, wf.y, wf.z);
        const distToCam = scratchWildPos.distanceTo(camera.position);
        if (distToCam > 95) {
          actor.root.visible = false;
          continue;
        }

        actor.root.visible = true;
        actor.root.position.set(wf.x, wf.y, wf.z);
        actor.root.rotation.y = wf.yaw;
        actor.tiltPivot.rotation.set(wf.pitch, 0, wf.roll);

        const wantShadow = actor.species !== 'forest_bird' && distToCam <= 55;
        if (wantShadow !== actor.shadowEnabled) {
          actor.shadowEnabled = wantShadow;
          for (const m of actor.meshes) {
            m.castShadow = wantShadow;
          }
        }

        if (distToCam <= 55) {
          updateWildlifeActorAnim(actor, wf.animState, frameDt, wf.animSpeedScale);
        } else if (tickParity) {
          updateWildlifeActorAnim(actor, wf.animState, frameDt * 2, wf.animSpeedScale);
        }
      }
    }

    // Synchronize environmental, vehicle, footstep, aviation, wildlife & fire audio with exact frame telemetry
    audioRef.current?.update(
      t,
      story,
      camera.position,
      heliPosRef.current,
      isMuted,
      volume,
      cues
    );
  });

  if (status !== 'PLAYING') return null;

  return (
    <group name="cinematic-intro-stage">
      <group ref={stageGroupRef} />
      {forestReady && (
        <CinematicEffects
          storyRef={storyRef}
          elapsedRef={elapsedRef}
          heliPosRef={heliPosRef}
          hoseOriginsRef={hoseOriginsRef}
          hoseTargetsRef={hoseTargetsRef}
        />
      )}
    </group>
  );
};

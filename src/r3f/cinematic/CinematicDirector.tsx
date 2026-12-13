'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Camera,
  CatmullRomCurve3,
  Color,
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  TubeGeometry,
  Vector3,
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
import { placeVehicleOnGround } from './vehicleGround';
import { TERRAIN_SEGMENTS } from '@/r3f/environment/ForestTerrain';
import { scenePointLights } from '@/r3f/environment/ScenePointLightRig';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import { windDirectionToVector2 } from '@/simulation/wind';
import {
  buildCampSiteAssembly,
  type CampSiteAssembly,
} from './assets/campProps';
import { buildDirtRoadGeometry, createDirtRoadMaterial } from './assets/dirtRoad';
import {
  animateHumanRig,
  loadFamilyCharacterRigs,
  loadFirefighterRigs,
  type HumanRig,
  type LoadedFamilyRoster,
} from './assets/humanModels';
import {
  disposeVehicleAssembly,
  loadEmergencyFleet,
  loadSuvVehicle,
  type CarAssembly,
  type FireTruckAssembly,
  type HelicopterAssembly,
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
  type WildlifeEnsemble,
} from './assets/wildlifeModels';
import { createFamilyStage, type FamilyStage } from './familyStage';
import { evaluateWildlifeSystem } from './wildlifeBehavior';
import {
  CinematicAudioEngine,
  type CinematicAudioMotionCues,
} from './cinematicAudio';
import { CinematicEffects } from './CinematicEffects';
import { FirstSpark } from './FirstSpark';
import { evaluateCarPose } from './carDrive';
import { CONVOY_END, PLANE_CUT, RELIEF_CUT, filmToHeli, filmToStory } from './filmClock';
import { CinemaLens } from './CinemaLens';
import { cinematicLook, evaluateLook } from './cinematicLook';
import { RELIEF_L200, RELIEF_RENEWAL, evaluateServiceCamera, serviceShotActive } from './serviceRoute';
import { ServiceUnits } from './serviceUnits';
import { evaluateTankerCamera, tankerPosition, tankerVisible } from './tankerFlight';
import {
  CINEMATIC_FIRE_PARAMS,
  resetCinematicFireSync,
  scrubRealSimulationToTime,
  startLiveCinematicFire,
} from './realFireSync';
import {
  CAMPFIRE_POS,
  CUT_CREW,
  CUT_FALLS,
  CUT_FIRE,
  CUT_HEADPOOL,
  CUT_STATION,
  EMBER_LANDING_POS,
  HOSE_TARGETS,
  NORMAL_FOV,
  STATION_BASE_Y,
  evaluateBucketPose,
  evaluateCinematicCamera,
  evaluateCinematicStory,
  evaluateHelicopterPose,
  PICNIC_CENTER_X,
  PICNIC_CENTER_Z,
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

function setLens(camera: Camera, fov: number): void {
  const cam = camera as PerspectiveCamera;
  if (!cam.isPerspectiveCamera || Math.abs(cam.fov - fov) < 0.005) return;
  cam.fov = fov;
  cam.updateProjectionMatrix();
}

/** The small, slow sway of a camera on a person's shoulder. A long lens shows less of it. */
function holdCamera(camera: Camera, film: number, amount: number): void {
  if (amount <= 0) return;
  const lens = ((camera as PerspectiveCamera).fov ?? NORMAL_FOV) / NORMAL_FOV;
  const k = amount * lens * 0.0052;
  const n = (a: number, b: number, c: number) =>
    Math.sin(film * a) * 0.55 + Math.sin(film * b + 1.7) * 0.3 + Math.sin(film * c + 4.1) * 0.15;
  camera.rotateX(n(1.13, 2.37, 5.9) * k);
  camera.rotateY(n(0.91, 2.05, 4.7) * k);
  camera.rotateZ(n(0.67, 1.49, 3.3) * k * 0.7);
}

const CINEMATIC_WIND = windDirectionToVector2(CINEMATIC_FIRE_PARAMS.windDirection);

const CREW_START_SPOTS: ReadonlyArray<[number, number]> = [
  [-10.2, 102.2], // Exits Truck 1
  [-10.8, 104.2], // Exits Truck 1
  [-12.0, 108.4], // Exits Truck 2
];

const CREW_FINAL_SPOTS: ReadonlyArray<[number, number]> = [
  [-2.5, 93.8],
  [-0.2, 94.8],
  [-4.4, 96.5],
];

interface EmergencyWaveAssets {
  firefighters: HumanRig[];
  truck1: FireTruckAssembly;
  truck2: FireTruckAssembly;
  heli: HelicopterAssembly;
  station: MountainStationAssembly | null;
  hoseMeshes: Mesh[];
  hoseMat: MeshStandardMaterial;
  /** Forest guard, Red Crescent and the state water service. */
  services: ServiceUnits | null;
}

interface MountedStageAssets {
  camp: CampSiteAssembly;
  wildlife: WildlifeEnsemble | null;
  family?: LoadedFamilyRoster | null;
  suv?: CarAssembly | null;
  emergency?: EmergencyWaveAssets | null;
}

/** A model that fails to load must not stop the film for good. */
const MAX_HOLD_SEC = 20;

export const CinematicDirector: React.FC = () => {
  const status = useCinematicStore((s) => s.status);
  const forestReady = useForestInitStore((s) => s.phase === 'ready');
  const { camera, gl, scene } = useThree();

  const stageGroupRef = useRef<Group | null>(null);
  const roadMeshRef = useRef<Mesh | null>(null);
  const roadSegsRef = useRef(0);
  const stageRef = useRef<MountedStageAssets | null>(null);
  const audioRef = useRef<CinematicAudioEngine | null>(null);
  const wave1ReadyRef = useRef<boolean>(false);
  const wave2TriggerRef = useRef<(() => void) | null>(null);
  const wave3TriggerRef = useRef<(() => void) | null>(null);

  /** Film seconds (with the tanker sequence) and the story seconds derived from them. */
  const elapsedRef = useRef<number>(0);
  const storyTimeRef = useRef<number>(0);
  const storyRef = useRef<CinematicStoryState>(evaluateCinematicStory(0));
  const heliPosRef = useRef<Vector3>(new Vector3(14, 36, 74));
  const bucketPosRef = useRef<Vector3>(new Vector3());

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
  const seekDriftRef = useRef(0);
  const heldSecRef = useRef(0);
  const lastElapsedRef = useRef<number>(0);
  const lastStoreSyncMsRef = useRef<number>(0);
  const lastSyncedStoreSecRef = useRef<number>(0);
  const liveFireStartedRef = useRef<boolean>(false);
  const heliDropCountRef = useRef<number>(0);
  const aftermathExtinguishedRef = useRef<boolean>(false);
  const lastHoseSuppressRef = useRef<number>(0);
  const prevFfPosRef = useRef<Array<[number, number] | null>>([null, null, null]);
  const frameTickRef = useRef<number>(0);
  const familyStageRef = useRef<FamilyStage | null>(null);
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
  const scratchQuat = useMemo(() => new Quaternion(), []);
  const scratchUp = useMemo(() => new Vector3(0, 1, 0), []);

  // Arrival & 3-point K-turn SUV curves following terrain-grounded dirt track seamlessly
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

  const truckDir1 = useMemo(() => new Vector3(), []);
  const truck1EndDir = useMemo(() => truck1RoadCurve.getTangent(1), [truck1RoadCurve]);

  useEffect(() => {
    if (status !== 'PLAYING' || !forestReady) return;
    const group = stageGroupRef.current;
    if (!group) return;

    let cancelled = false;
    let wave2State: 'idle' | 'loading' | 'ready' = 'idle';
    let wave3State: 'idle' | 'loading' | 'ready' = 'idle';
    wave1ReadyRef.current = false;
    if (typeof window !== 'undefined') {
      (window as unknown as { __CINEMATIC_STAGE_READY?: boolean }).__CINEMATIC_STAGE_READY = false;
    }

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
    const roadMat = createDirtRoadMaterial();
    const roadMesh = new Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    roadMesh.renderOrder = -1; // ground: below every other translucent thing
    roadMesh.visible = false;
    roadMeshRef.current = roadMesh;
    roadSegsRef.current = terrainSegs;
    group.add(roadMesh);

    const audio = new CinematicAudioEngine();
    audioRef.current = audio;

    // Position camera cleanly at t=0 immediately
    const initCam = evaluateCinematicCamera(0);
    camera.position.set(...initCam.pos);
    camera.lookAt(...initCam.target);

    const yieldMs = (ms: number) =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      });

    const loadWave2 = async () => {
      if (wave2State !== 'idle' || cancelled || !group || !stageRef.current) return;
      wave2State = 'loading';
      try {
        const [family, suv] = await Promise.all([
          loadFamilyCharacterRigs(),
          loadSuvVehicle(),
        ]);
        if (cancelled || !group || !stageRef.current || !family || !suv) {
          if (family) {
            disposeHierarchy(family.father.root);
            disposeHierarchy(family.mother.root);
            disposeHierarchy(family.son.root);
            disposeHierarchy(family.daughter.root);
          }
          if (suv) {
            disposeVehicleAssembly(suv.root);
          }
          wave2State = 'idle';
          return;
        }

        const warmTargets: Object3D[] = [
          family.father.root,
          family.mother.root,
          family.son.root,
          family.daughter.root,
          suv.root,
        ];
        const groundBase = sampleTerrainHeight(camera.position.x, camera.position.z);
        for (const obj of warmTargets) {
          if (cancelled) break;
          await compileObjectAsync(gl, obj, camera, scene);
          if (cancelled) break;
          await warmDrawBelowGround(obj, group, camera, groundBase);
        }

        if (cancelled || !group || !stageRef.current) {
          disposeHierarchy(family.father.root);
          disposeHierarchy(family.mother.root);
          disposeHierarchy(family.son.root);
          disposeHierarchy(family.daughter.root);
          disposeVehicleAssembly(suv.root);
          wave2State = 'idle';
          return;
        }

        suv.root.visible = false;
        family.father.root.visible = false;
        family.mother.root.visible = false;
        family.son.root.visible = false;
        family.daughter.root.visible = false;
        group.add(
          suv.root,
          family.father.root,
          family.mother.root,
          family.son.root,
          family.daughter.root
        );
        stageRef.current.family = family;
        stageRef.current.suv = suv;
        wave2State = 'ready';
      } catch {
        wave2State = 'idle';
      }
    };

    const loadWave3 = async () => {
      if (wave3State !== 'idle' || cancelled || !group || !stageRef.current) return;
      wave3State = 'loading';
      try {
        const [firefighters, fleet, station, services] = await Promise.all([
          loadFirefighterRigs(),
          loadEmergencyFleet(),
          loadMountainStation(),
          ServiceUnits.load(),
        ]);
        if (cancelled || !group || !stageRef.current || !firefighters || !fleet) {
          if (firefighters) firefighters.forEach((f) => disposeHierarchy(f.root));
          if (fleet) {
            disposeVehicleAssembly(fleet.truck1.root);
            disposeVehicleAssembly(fleet.truck2.root);
            disposeVehicleAssembly(fleet.heli.root);
          }
          if (station) disposeHierarchy(station.root);
          services?.dispose();
          wave3State = 'idle';
          return;
        }

        const hoseMat = new MeshStandardMaterial({ color: '#18181b', roughness: 0.72 });
        const hoseMeshes: Mesh[] = [];
        for (let i = 0; i < firefighters.length; i++) {
          const ff = firefighters[i];
          const [fx, fz] = CREW_FINAL_SPOTS[i];
          const [sTx, sTz] = HOSE_TARGETS[i];
          const fy = sampleTerrainHeight(fx, fz);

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

        if (station) {
          station.root.position.set(STATION_POS[0], STATION_BASE_Y, STATION_POS[1]);
          station.root.rotation.y = STATION_YAW_RAD;
          station.root.visible = true;
          await compileObjectAsync(gl, station.root, camera, scene);
          if (!cancelled) await warmDrawBelowGround(station.root, group, camera, sampleTerrainHeight(camera.position.x, camera.position.z));
        }

        const warmTargets: Object3D[] = [
          ...firefighters.map((f) => f.root),
          fleet.truck1.root,
          fleet.truck2.root,
          fleet.heli.root,
          ...hoseMeshes.slice(0, 1),
        ];
        const groundBase = sampleTerrainHeight(camera.position.x, camera.position.z);
        for (const obj of warmTargets) {
          if (cancelled) break;
          const prevParent = obj.parent;
          if (prevParent) prevParent.remove(obj);
          await compileObjectAsync(gl, obj, camera, scene);
          if (cancelled) break;
          await warmDrawBelowGround(obj, group, camera, groundBase);
          if (prevParent) prevParent.add(obj);
        }
        for (const obj of services ? [...services.root.children] : []) {
          if (cancelled) break;
          services!.root.remove(obj);
          obj.visible = true;
          await compileObjectAsync(gl, obj, camera, scene);
          if (!cancelled) await warmDrawBelowGround(obj, group, camera, groundBase);
          obj.visible = false;
          services!.root.add(obj);
        }

        if (cancelled || !group || !stageRef.current) {
          hoseMeshes.forEach((h) => {
            group.remove(h);
            disposeHierarchy(h);
          });
          hoseMat.dispose();
          firefighters.forEach((f) => disposeHierarchy(f.root));
          disposeVehicleAssembly(fleet.truck1.root);
          disposeVehicleAssembly(fleet.truck2.root);
          disposeVehicleAssembly(fleet.heli.root);
          if (station) disposeHierarchy(station.root);
          services?.dispose();
          wave3State = 'idle';
          return;
        }

        fleet.truck1.root.visible = false;
        fleet.truck2.root.visible = false;
        fleet.heli.root.visible = false;
        firefighters.forEach((f) => {
          f.root.visible = false;
          group.add(f.root);
        });
        group.add(fleet.truck1.root, fleet.truck2.root, fleet.heli.root);
        if (station) group.add(station.root);
        if (services) {
          services.hideAll();
          group.add(services.root);
        }

        stageRef.current.emergency = {
          firefighters,
          truck1: fleet.truck1,
          truck2: fleet.truck2,
          heli: fleet.heli,
          station,
          hoseMeshes,
          hoseMat,
          services,
        };
        wave3State = 'ready';
      } catch {
        wave3State = 'idle';
      }
    };

    wave2TriggerRef.current = () => {
      void loadWave2();
    };
    wave3TriggerRef.current = () => {
      void loadWave3();
    };

    // Wave 1 (Act 1 immediate): road + campsite + woodland wildlife ONLY (skip before 10s never fetches SUV/Station/Trucks/Heli)
    void (async () => {
      await compileObjectAsync(gl, roadMesh, camera, scene);
      if (cancelled || !group) return;
      roadMesh.visible = true;

      await yieldMs(90);
      if (cancelled || !group) return;

      const [camp, wildlife] = await Promise.all([
        buildCampSiteAssembly(
          PICNIC_CENTER_X,
          PICNIC_CENTER_Z,
          CAMPFIRE_POS[0],
          CAMPFIRE_POS[2],
          EMBER_LANDING_POS[0],
          EMBER_LANDING_POS[2]
        ),
        loadWildlifeEnsemble(),
      ]);

      if (!cancelled && group) {
        await compileObjectAsync(gl, camp.root, camera, scene);
        if (!cancelled) await warmDrawBelowGround(camp.root, group, camera, sampleTerrainHeight(camera.position.x, camera.position.z));
      }
      if (!cancelled && group && wildlife) {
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

      if (cancelled || !group) {
        disposeHierarchy(camp.root);
        camp.blanketTex.dispose();
        if (wildlife) disposeWildlifeEnsemble(wildlife);
        return;
      }

      group.add(camp.root);
      if (wildlife) {
        wildlife.all.forEach((w) => {
          w.root.visible = false;
          group.add(w.root);
        });
      }

      stageRef.current = {
        camp,
        wildlife,
        family: null,
        suv: null,
        emergency: null,
      };
      wave1ReadyRef.current = true;

      if (typeof window !== 'undefined') {
        (window as unknown as { __CINEMATIC_STAGE_READY?: boolean }).__CINEMATIC_STAGE_READY = true;
      }

      // If user sought ahead while Wave 1 was loading, immediately trigger needed waves
      const curT = filmToStory(useCinematicStore.getState().elapsedSec);
      if (curT >= 10.0) void loadWave2();
      if (curT >= 110.0) void loadWave3();
    })();

    return () => {
      cancelled = true;
      wave1ReadyRef.current = false;
      wave2TriggerRef.current = null;
      wave3TriggerRef.current = null;
      if (typeof window !== 'undefined') {
        (window as unknown as { __CINEMATIC_STAGE_READY?: boolean }).__CINEMATIC_STAGE_READY = false;
      }
      if (scenePointLights.beaconLight) {
        scenePointLights.beaconLight.intensity = 0;
      }
      audio.dispose();
      audioRef.current = null;
      useCinematicStore.getState().setBuffering(false);
      cinematicLook.active = false;
      setLens(camera, NORMAL_FOV);

      if (roadMeshRef.current) {
        group.remove(roadMeshRef.current);
        disposeHierarchy(roadMeshRef.current);
        roadMeshRef.current = null;
      }

      const st = stageRef.current;
      stageRef.current = null;
      if (st) {
        group.remove(st.camp.root);
        disposeHierarchy(st.camp.root);
        st.camp.blanketTex.dispose();

        if (st.wildlife) {
          st.wildlife.all.forEach((w) => group.remove(w.root));
          disposeWildlifeEnsemble(st.wildlife);
        }
        if (st.suv) {
          group.remove(st.suv.root);
          disposeVehicleAssembly(st.suv.root);
        }
        if (st.family) {
          group.remove(
            st.family.father.root,
            st.family.mother.root,
            st.family.son.root,
            st.family.daughter.root
          );
          disposeHierarchy(st.family.father.root);
          disposeHierarchy(st.family.mother.root);
          disposeHierarchy(st.family.son.root);
          disposeHierarchy(st.family.daughter.root);
        }
        if (st.emergency) {
          const em = st.emergency;
          group.remove(
            em.truck1.root,
            em.truck2.root,
            em.heli.root,
            ...(em.station ? [em.station.root] : []),
            ...em.firefighters.map((f) => f.root),
            ...em.hoseMeshes
          );
          disposeVehicleAssembly(em.truck1.root);
          disposeVehicleAssembly(em.truck2.root);
          disposeVehicleAssembly(em.heli.root);
          if (em.station) disposeHierarchy(em.station.root);
          em.firefighters.forEach((f) => disposeHierarchy(f.root));
          em.hoseMeshes.forEach((h) => disposeHierarchy(h));
          em.hoseMat.dispose();
          if (em.services) {
            group.remove(em.services.root);
            em.services.dispose();
          }
        }
      }
    };
  }, [status, forestReady, camera, gl, scene]);

  useFrame((_, delta) => {
    const store = useCinematicStore.getState();
    if (store.status !== 'PLAYING') return;

    // Gate cinematic timeline cleanly until Worker/incremental forest AND Wave 1 stage assets are ready
    if (useForestInitStore.getState().phase !== 'ready' || !wave1ReadyRef.current) {
      const initPose = evaluateCinematicCamera(0);
      camera.position.set(...initPose.pos);
      camera.lookAt(...initPose.target);
      return;
    }

    // Detect external seek (cinematic:seek) without triggering 60Hz Zustand writes
    let sought = false;
    if (Math.abs(store.elapsedSec - lastSyncedStoreSecRef.current) > 0.25) {
      sought = true;
      seekDriftRef.current += Math.abs(store.elapsedSec - elapsedRef.current);
      elapsedRef.current = store.elapsedSec;
      lastSyncedStoreSecRef.current = store.elapsedSec;
    } else {
      // Dragged ahead of the loading: wait for the actors instead of showing an empty stage
      const due = filmToStory(elapsedRef.current);
      const stage = stageRef.current;
      const missing = stage !== null && ((due >= 20 && !stage.family) || (due >= 146.8 && !stage.emergency));
      heldSecRef.current = missing ? heldSecRef.current + Math.min(0.5, delta) : 0;
      const hold = missing && heldSecRef.current < MAX_HOLD_SEC;
      store.setBuffering(hold);
      if (!hold) elapsedRef.current += Math.max(0, Math.min(0.08, delta));
    }

    if (elapsedRef.current >= CINEMATIC_TOTAL_DURATION) {
      store.completeIntro();
      return;
    }

    const film = elapsedRef.current;
    const t = filmToStory(film);
    storyTimeRef.current = t;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Throttle React overlay updates to 10Hz (every 100ms) instead of 60Hz
    if (nowMs - lastStoreSyncMsRef.current >= 100) {
      lastStoreSyncMsRef.current = nowMs;
      lastSyncedStoreSecRef.current = film;
      store.setElapsedSec(film);
    }

    const isMuted = store.isMuted || useCinematicStore.getState().isBuffering;
    const { volume } = store;
    // Many short steps of a slow drag add up to a jump as well
    const jumpDetected = Math.abs(film - lastElapsedRef.current) > 1.8 || (sought && seekDriftRef.current > 1.8);
    if (jumpDetected) seekDriftRef.current = 0;
    lastElapsedRef.current = film;
    const story = evaluateCinematicStory(t);
    storyRef.current = story;

    // Trigger lazy Wave 2 / Wave 3 loading ahead of Act 2 / Act 6 appearance
    if (t >= 10.0) wave2TriggerRef.current?.();
    if (t >= 110.0) wave3TriggerRef.current?.();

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
    const onTanker = tankerVisible(film);
    const onService = serviceShotActive(film);
    const camPose: { pos: [number, number, number]; target: [number, number, number]; fov?: number } = onTanker
      ? evaluateTankerCamera(film)
      : onService
      ? evaluateServiceCamera(film)
      : evaluateCinematicCamera(t);
    camera.position.set(...camPose.pos);
    camera.lookAt(...camPose.target);
    setLens(camera, camPose.fov ?? NORMAL_FOV);
    cinematicLook.look = evaluateLook(
      t,
      !onService ? null : film < CONVOY_END ? 'scouts' : film < RELIEF_CUT + RELIEF_L200 ? 'relief' : film < RELIEF_CUT + RELIEF_RENEWAL ? 'water' : 'renewal'
    );
    cinematicLook.active = true;

    // Helicopter shots: the operator keeps the aircraft in frame
    if (t >= CUT_STATION && t < CUT_CREW && !onTanker && !onService) {
      const [hx, hy, hz] = evaluateHelicopterPose(t).pos;
      if (t >= CUT_FIRE) {
        // Flies alongside, the bucket and the burning forest below in view
        const a = 0.5 - (t - CUT_FIRE) * 0.045;
        camera.position.set(hx + Math.sin(a) * 25, hy + 2.5, hz + Math.cos(a) * 25);
        camera.lookAt(hx - 1.5, hy - 9.5, hz);
      } else {
        const ease = (from: number, to: number) => smooth((t - from) / (to - from));
        const w = t < CUT_FALLS ? 0.6 * ease(152.9, 154.6) : t < CUT_HEADPOOL ? 0 : 0.85;
        camera.lookAt(
          lerp(camPose.target[0], hx, w),
          lerp(camPose.target[1], hy - (t < CUT_FALLS ? 1 : 4.5), w),
          lerp(camPose.target[2], hz, w)
        );
      }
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

    cues.tankerLevel = 0;
    cues.tankerWater = 0;
    if (onTanker) {
      const s = film - PLANE_CUT;
      const range = (at: number) => camera.position.distanceTo(scratchDir1.set(...tankerPosition(at)));
      const d = range(s);
      cues.tankerLevel = Math.min(1, Math.pow(42 / Math.max(42, d), 1.3));
      cues.tankerDoppler = 1 / (1 + (range(s + 0.1) - range(s - 0.1)) / 0.2 / 340);
      cues.tankerWater = smooth((s - 4.7) / 0.5) * (1 - smooth((s - 7.2) / 2));
    }

    const stage = stageRef.current;
    if (!stage) {
      holdCamera(camera, film, cinematicLook.look.hand);
      audioRef.current?.update(
        t,
        story,
        camera.position,
        heliPosRef.current,
        isMuted,
        volume,
        cues,
        film
      );
      return;
    }

    const { camp, wildlife, family, suv, emergency } = stage;
    const terrainSegs = TERRAIN_SEGMENTS[useSimulationStore.getState().qualityPreset];
    // The road strip lies on the terrain triangles, which change with the quality preset
    if (roadMeshRef.current && roadSegsRef.current !== terrainSegs) {
      roadMeshRef.current.geometry.dispose();
      roadMeshRef.current.geometry = buildDirtRoadGeometry(terrainSegs);
      roadSegsRef.current = terrainSegs;
    }
    const station = emergency?.station ?? null;

    if (station) {
      station.towerBeaconMat.emissiveIntensity = story.stationDispatchActive
        ? Math.sin(t * 9.0) > 0
          ? 4.8
          : 0.8
        : 1.4 + Math.sin(t * 2.5) * 0.6;
      station.watchBeaconMat.emissiveIntensity = station.towerBeaconMat.emissiveIntensity;
      station.padBeaconMat.emissiveIntensity =
        story.stationDispatchActive || t >= CUT_STATION ? 3.2 : 0.7;
    }

    // 3. Coal glow (the kettle grill belongs to the picnic site and stays there)
    camp.bbqCoalMat.emissiveIntensity = 1.45 * story.campfireLevel;
    if (camp.bbqLidPivot) {
      camp.bbqLidPivot.rotation.x = -0.95;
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

    // 6. Family SUV Arrival, Parking, Doors/Tailgate & 3-Point K-Turn Departure
    if (suv) {
      suv.root.visible = story.suvVisible;
      if (story.suvVisible) {
        const car = evaluateCarPose(t);
        const p = scratchAheadOut.set(car.x, 0, car.z);
        placeVehicleOnGround(suv.root, suv.wheelRollGroups, car.x, car.z, Math.sin(car.yaw), Math.cos(car.yaw), terrainSegs);
        p.y = suv.root.position.y;

        // The camera operator keeps the moving car in frame on arrival and departure
        const ease = (from: number, to: number) => smooth(Math.min(1, Math.max(0, (t - from) / (to - from))));
        const follow = t < 60 ? 1 - ease(30.2, 32.2) : ease(76.2, 78.0) * (1 - ease(85.2, 87.6));
        if (follow > 0) {
          camera.lookAt(
            lerp(camPose.target[0], p.x, follow),
            lerp(camPose.target[1], p.y + 0.9, follow),
            lerp(camPose.target[2], p.z, follow)
          );
        }

        for (const pivot of suv.frontSteerPivots) {
          pivot.rotation.y = car.steer;
        }

        if (prevCarPosRef.current) {
          const dist = p.distanceTo(prevCarPosRef.current);
          if (dist < 4.0) {
            carRollAngleRef.current += (dist / suv.wheelRadius) * (car.reversing ? -1 : 1);
            if (!jumpDetected && car.moving) {
              cues.suvSpeedMps = dist / frameDt;
            }
          }
        } else {
          prevCarPosRef.current = new Vector3();
        }
        prevCarPosRef.current.copy(p);
        for (const wg of suv.wheelRollGroups) {
          wg.rotation.x = carRollAngleRef.current;
        }

        const boardingLights = t >= 75.4 && t < 76.4;
        const drivingLights = car.moving;
        suv.headLightMat.emissiveIntensity = drivingLights ? 2.1 : 0.2;
        suv.tailLightMat.emissiveIntensity = boardingLights
          ? 2.4
          : drivingLights
          ? 1.1
          : 0.3;

        const accelTilt = car.reversing && car.moving ? -0.025 * Math.sin(((t - 76.2) / 3.2) * Math.PI) : 0;
        suv.chassisTiltGroup.rotation.x = accelTilt;
      }
    }

    // 6b. Family, doors, trunk, tent, picnic cloth and everything they carry
    if (!familyStageRef.current || familyStageRef.current.camp !== camp) {
      familyStageRef.current = createFamilyStage(camp);
    }
    familyStageRef.current.update(t, family ?? null, suv ?? null, cues);

    // 7–9. Emergency Response Fleet, Helicopter & Firefighters (Wave 3)
    // The helicopter flies home during the tanker's run, so it keeps its own time
    const heliTime = filmToHeli(film);
    const heliPose = evaluateHelicopterPose(heliTime);
    cues.heliRotorRPM = emergency && heliPose.visible ? heliPose.rotorRPMScale : 0;

    if (emergency) {
      const { heli, truck1, truck2, firefighters, hoseMeshes, services } = emergency;
      if (services) {
        const speed = services.update(film, camera, terrainSegs);
        if (!jumpDetected) cues.truckSpeedMps = speed;
      }
      heli.root.visible = heliPose.visible;
      if (heliPose.visible) {
        const [hx, hy, hz] = heliPose.pos;
        heli.root.position.set(hx, hy, hz);
        heli.root.rotation.set(heliPose.pitch, heliPose.yaw, heliPose.roll);
        heliPosRef.current.set(hx, hy, hz);

        heli.mainRotorPivot.rotation.y += delta * 28 * heliPose.rotorRPMScale;
        heli.tailRotorPivot.rotation.x += delta * 54 * heliPose.rotorRPMScale;

        const wsObj = heli.waterSurfaceObj;
        if (wsObj) {
          wsObj.visible = story.bucketFillLevel > 0.02;
          wsObj.position.y = lerp(
            heli.waterFullY - 0.55,
            heli.waterFullY,
            story.bucketFillLevel
          );
          const surfScale = Math.max(0.28, Math.sqrt(story.bucketFillLevel));
          wsObj.scale.set(surfScale, 1, surfScale);
        }
        const dvObj = heli.dumpValveObj;
        if (dvObj) {
          const vs = 1 + story.dumpValveOpen * 0.22;
          dvObj.scale.set(vs, 1 + story.dumpValveOpen * 0.42, vs);
        }

        // Bucket on its long line: hangs along the line, whatever the helicopter's own tilt
        const bucket = evaluateBucketPose(heliTime);
        heli.bucketRigGroup.visible = bucket !== null;
        if (bucket) {
          bucketPosRef.current.set(...bucket.pos);
          heli.root.updateMatrixWorld(true);
          heli.bucketRigGroup.position.copy(heli.root.worldToLocal(scratchDir2.copy(bucketPosRef.current)));
          const hangs = bucket.line > 0.05;
          if (hangs) scratchQuat.setFromUnitVectors(scratchUp, scratchDir1.set(...bucket.hook).sub(bucketPosRef.current).normalize());
          else scratchQuat.identity();
          heli.bucketRigGroup.quaternion.copy(heli.root.quaternion).invert().multiply(scratchQuat);
          heli.bucketLine.visible = hangs;
          // down to the folded bag at first, later the bridle takes over
          const below = 0.45 * (1 - bucket.open);
          heli.bucketLine.position.y = -below;
          heli.bucketLine.scale.y = Math.max(0.01, bucket.line + below);
          // a folded bag that fills out as soon as it is clear of the skids
          const wide = lerp(0.26, 1, bucket.open);
          heli.bucketBody?.scale.set(wide, lerp(0.34, 1, bucket.open), wide);
        }

        // Dispatch 3 staggered live aerial drops aligned with visual cascade + nearest live fire cluster
        if (story.waterDropT > 0.01 && !jumpDetected) {
          const dropThresholds = [0.22, 0.5, 0.78];
          const nextDropIdx = heliDropCountRef.current;
          if (nextDropIdx < dropThresholds.length && story.waterDropT >= dropThresholds[nextDropIdx]) {
            heliDropCountRef.current = nextDropIdx + 1;
            const simStore = useSimulationStore.getState();
            const impactX = hx + CINEMATIC_WIND.x * 3.5;
            const impactZ = hz + CINEMATIC_WIND.z * 3.5;
            const impactGrid = worldToGrid(impactX, impactZ);
            simStore.enqueueWaterSuppress(impactGrid.col, impactGrid.row, 5, 0.94);
            fireRuntimeState.pushWaterBurst(
              impactX,
              sampleTerrainHeight(impactX, impactZ),
              impactZ,
              12.0
            );

            let nearestCluster: (typeof fireRuntimeState.clusters)[number] | null = null;
            let nearestDistSq = 22 * 22;
            for (const c of fireRuntimeState.clusters) {
              const dSq = (c.worldX - impactX) ** 2 + (c.worldZ - impactZ) ** 2;
              if (dSq < nearestDistSq) {
                nearestDistSq = dSq;
                nearestCluster = c;
              }
            }
            if (nearestCluster) {
              const cg = worldToGrid(nearestCluster.worldX, nearestCluster.worldZ);
              simStore.enqueueWaterSuppress(cg.col, cg.row, 5, 0.94);
            }
          }
        }
      }

      // Euro Fire Engine Convoy Driving, Cab Doors & Ground Crew Hose Deployment
      // The scouts' cars have the road to themselves first
      const trucksVisible = film >= CONVOY_END;
      truck1.root.visible = trucksVisible;
      truck2.root.visible = trucksVisible;

      if (trucksVisible) {
        const easeBrake = 1 - Math.pow(1 - story.truckArrivalT, 2.1);

        const p1 = truck1RoadCurve.getPoint(easeBrake);
        const a1 = truck1RoadCurve.getPoint(Math.min(1, easeBrake + 0.02));
        truckDir1.subVectors(a1, p1);
        if (truckDir1.lengthSq() < 1e-6) truckDir1.copy(truck1EndDir);
        placeVehicleOnGround(truck1.root, truck1.wheels, p1.x, p1.z, truckDir1.x, truckDir1.z, terrainSegs);
        p1.y = truck1.root.position.y;

        const t2Frac = Math.max(0, easeBrake * 0.96);
        const p2 = truck2RoadCurve.getPoint(t2Frac);
        const a2 = truck2RoadCurve.getPoint(Math.min(1, t2Frac + 0.02));
        placeVehicleOnGround(truck2.root, truck2.wheels, p2.x, p2.z, a2.x - p2.x, a2.z - p2.z, terrainSegs);
        p2.y = truck2.root.position.y;

        const updateTruckRoll = (idx: 0 | 1, curPos: Vector3, wheels: Object3D[], r: number) => {
          const prev = prevTruckPosRef.current[idx];
          if (prev) {
            const d = curPos.distanceTo(prev);
            if (d < 4.0) {
              truckRollAngleRef.current[idx] += d / r;
              if (idx === 0 && !jumpDetected) {
                cues.truckSpeedMps = Math.max(cues.truckSpeedMps ?? 0, d / frameDt);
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
        updateTruckRoll(0, p1, truck1.wheels, truck1.wheelRadius);
        updateTruckRoll(1, p2, truck2.wheels, truck2.wheelRadius);

        const truckDoorSwing = 0.95 * story.truckDoorsOpenT;
        for (const tr of [truck1, truck2]) {
          if (tr.doorPivots.fl) tr.doorPivots.fl.rotation.y = truckDoorSwing;
          if (tr.doorPivots.rl) tr.doorPivots.rl.rotation.y = truckDoorSwing;
          if (tr.doorPivots.fr) tr.doorPivots.fr.rotation.y = -truckDoorSwing;
          if (tr.doorPivots.rr) tr.doorPivots.rr.rotation.y = -truckDoorSwing;
        }

        const strobe = Math.sin(t * 14) > 0;
        truck1.beaconRedMat.emissiveIntensity = strobe ? 2.4 : 0.2;
        truck1.beaconBlueMat.emissiveIntensity = strobe ? 0.2 : 2.4;
        truck2.beaconRedMat.emissiveIntensity = strobe ? 0.2 : 2.4;
        truck2.beaconBlueMat.emissiveIntensity = strobe ? 2.4 : 0.2;

        if (scenePointLights.beaconLight) {
          scenePointLights.beaconLight.position.set(p1.x, p1.y + 4.2, p1.z);
          scenePointLights.beaconLight.color.set(strobe ? '#ef4444' : '#3b82f6');
          scenePointLights.beaconLight.intensity = 4.8;
        }
      } else if (scenePointLights.beaconLight) {
        scenePointLights.beaconLight.intensity = 0;
      }

      const crewsVis = story.groundCrewsActive;

      hoseMeshes.forEach((h) => {
        h.visible = crewsVis && story.crewAdvanceT >= 0.94 && story.crewInspectT < 0.15;
      });

      if (crewsVis && story.hoseStreamLevel > 0.25 && !jumpDetected && t - lastHoseSuppressRef.current > 0.45) {
        lastHoseSuppressRef.current = t;
        const simStore = useSimulationStore.getState();
        // The simulation's own hotspots are out of shot; the jets land on HOSE_TARGETS
        for (const c of fireRuntimeState.clusters.slice(0, 3)) {
          const g = worldToGrid(c.worldX, c.worldZ);
          simStore.enqueueWaterSuppress(g.col, g.row, 4, 0.85);
        }
        for (const [tx, tz] of HOSE_TARGETS) {
          const g = worldToGrid(tx, tz);
          simStore.enqueueWaterSuppress(g.col, g.row, 3, 0.65);
          fireRuntimeState.pushWaterBurst(tx, sampleTerrainHeight(tx, tz), tz, 3.0);
        }
      }

      firefighters.forEach((ff, idx) => {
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
        const [startX, startZ] = CREW_START_SPOTS[idx];
        const [finalX, finalZ] = CREW_FINAL_SPOTS[idx];
        const [tx, tz] = HOSE_TARGETS[idx];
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
        const ty = sampleTerrainHeight(tx, tz) + 0.7;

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
          isFfMoving ? ffWalkRad : film + idx * 0.4,
          0,
          ffGaitBlend,
          isFfMoving
        );

        ff.root.updateMatrixWorld(true);
        (ff.nozzleTipSocket ?? ff.handMountR).getWorldPosition(hoseOriginsRef.current[idx]);
        hoseTargetsRef.current[idx].set(tx, ty, tz);
      });
    }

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

    holdCamera(camera, film, cinematicLook.look.hand);

    // Synchronize environmental, vehicle, footstep, aviation, wildlife & fire audio with exact frame telemetry
    audioRef.current?.update(
      t,
      story,
      camera.position,
      heliPosRef.current,
      isMuted,
      volume,
      cues,
      film
    );
  });

  if (status !== 'PLAYING') return null;

  return (
    <group name="cinematic-intro-stage">
      <group ref={stageGroupRef} />
      <CinemaLens />
      {forestReady && <FirstSpark elapsedRef={storyTimeRef} />}
      {forestReady && (
        <CinematicEffects
          storyRef={storyRef}
          elapsedRef={storyTimeRef}
          filmRef={elapsedRef}
          hoseOriginsRef={hoseOriginsRef}
          hoseTargetsRef={hoseTargetsRef}
        />
      )}
    </group>
  );
};

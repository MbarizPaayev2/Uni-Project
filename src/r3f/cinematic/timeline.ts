// ============================================================
// MASTER CINEMATIC TIMELINE — THE LAST EMBER (200.0s / 3m20s)
// Deterministic 8-Act environmental disaster film:
//   Act 1 (0–24s):   The Calm Before the Fire (Forest, Pond & Clearing)
//   Act 2 (24–60s):  A Perfect Day (SUV Arrives, Doors Open, Unload, BBQ)
//   Act 3 (60–92s):  The Forgotten Fire (Cleanup, SUV Leaves, Coals Reveal)
//   Act 4 (92–114s): The First Spark (Wind Gust, Ember Arc, Smoke -> Flames)
//   Act 5 (114–144s):The Forest Is Burning (Real Sim Wildfire Escalation)
//   Act 6 (144–176s):Emergency Response (Fire Engine, Crews, Heli Water Drop)
//   Act 7 (176–190s):The Aftermath (Mop-Up Inspection & Charred Contrast)
//   Act 8 (190–200s):Final Message (Fade to Black + Handover)
// ============================================================

import { Vector3 } from 'three';
import {
  DEFAULT_CAMERA_POSITION,
  DEFAULT_CAMERA_TARGET,
} from '@/r3f/camera/cameraConstants';
import {
  STATION_POS,
  STATION_YAW_RAD,
  sampleTerrainHeight,
} from '@/r3f/environment/terrainMath';

export type HeliWaterState =
  | 'staged_full'
  | 'approaching_full'
  | 'releasing'
  | 'empty'
  | 'returning_empty';

export interface HelicopterPose {
  visible: boolean;
  pos: [number, number, number];
  pitch: number;
  yaw: number;
  roll: number;
  rotorRPMScale: number;
  speedRatio: number;
}

export interface CameraKeyframe {
  time: number;
  pos: [number, number, number];
  target: [number, number, number];
}

export interface CinematicStoryState {
  sceneNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  titleOpacity: number;
  // Act 2 & 3 SUV arrival, doors & camp setup
  suvVisible: boolean;
  carArrivalT: number;
  carDepartureT: number;
  suvDoorsOpenT: number;
  suvTailgateOpenT: number;
  setupStageT: number;
  bbqActiveT: number;
  // Act 2 & 3 Family visibility, cleanup & blanket folding
  familyVisible: boolean;
  familyAlpha: number;
  cleanupStageT: number;
  blanketFoldT: number;
  familyDepartureT: number;
  // Act 3/4 Wind, forgotten coals & ember touchdown
  windIntensity: number;
  campfireLevel: number;
  emberFlightT: number;
  emberLanded: boolean;
  grassSmolderT: number;
  grassIgnitionActive: boolean;
  grassFireIntensity: number;
  // Act 5–7 Simulation & emergency response
  stationDispatchActive: boolean;
  wildfireActive: boolean;
  wildfireScale: number;
  wildfireChar: number;
  heliActive: boolean;
  heliFlightT: number;
  heliWaterState: HeliWaterState;
  bucketFillLevel: number;
  dumpValveOpen: number;
  waterDropT: number;
  suppressionSteam: number;
  truckArrivalT: number;
  truckDoorsOpenT: number;
  crewAdvanceT: number;
  crewInspectT: number;
  crewBoardT: number;
  groundCrewsActive: boolean;
  hoseStreamLevel: number;
  // Act 1/8 Atmosphere & Fade to Black
  godRaysOpacity: number;
  sunWarmth: number;
  fadeToBlackT: number;
  messageLine1Opacity: number;
  messageLine2Opacity: number;
  handoverFadeOut: number;
}

export const PICNIC_CENTER_X = 4.0;
export const PICNIC_CENTER_Z = 96.5;

export const SUV_PARKED_POS: [number, number, number] = [
  -8.8,
  sampleTerrainHeight(-8.8, 103.5),
  103.5,
];

export const POND_CENTER_POS: [number, number, number] = [
  15.5,
  sampleTerrainHeight(15.5, 102.0),
  102.0,
];

export const CAMPFIRE_POS: [number, number, number] = [
  5.8,
  sampleTerrainHeight(5.8, 96.2),
  96.2,
];

export const EMBER_LANDING_POS: [number, number, number] = [
  8.4,
  sampleTerrainHeight(8.4, 89.2),
  89.2,
];

export const WILDFIRE_CENTER_X = 14.0;
export const WILDFIRE_CENTER_Z = 72.0;

// Derived world center of Mountain Station 112 Helipad surface (local offset [9.5, 0.22, 2.0])
const HELIPAD_LOCAL_X = 9.5;
const HELIPAD_LOCAL_Z = 2.0;
const ST_COS = Math.cos(STATION_YAW_RAD);
const ST_SIN = Math.sin(STATION_YAW_RAD);
const STATION_PAD_BASE_Y = sampleTerrainHeight(STATION_POS[0], STATION_POS[1]);
export const STATION_HELIPAD_WORLD_POS: [number, number, number] = [
  STATION_POS[0] + HELIPAD_LOCAL_X * ST_COS + HELIPAD_LOCAL_Z * ST_SIN,
  STATION_PAD_BASE_Y + 0.22,
  STATION_POS[1] - HELIPAD_LOCAL_X * ST_SIN + HELIPAD_LOCAL_Z * ST_COS,
];
// Helicopter landing skids rest 1.42 m below model origin
export const HELI_PAD_ORIGIN_Y = STATION_HELIPAD_WORLD_POS[1] + 1.42;

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function lerpAngleRad(a: number, b: number, t: number): number {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * Math.max(0, Math.min(1, t));
}

export function evaluateHelicopterPose(tSec: number): HelicopterPose {
  const t = Math.max(0, Math.min(200.0, tSec));
  const [padX, , padZ] = STATION_HELIPAD_WORLD_POS;
  const parkedY = HELI_PAD_ORIGIN_Y;
  const visible = t >= 144.0 && t <= 183.0;
  const fireHoverX = 14.5;
  const fireHoverZ = 75.0;
  const approachYaw = Math.atan2(fireHoverX - padX, fireHoverZ - padZ);
  const hoverStartYaw = -Math.PI * 0.55;
  const hoverEndYaw = -Math.PI * 0.55 - 0.22;
  const returnYaw = Math.atan2(padX - 11.5, padZ - 71.0);

  if (t < 157.0) {
    // Grounded on Mountain Radio Station 112 Helipad; spools up cleanly during 153..157s
    const spoolT = smoothstep(153.2, 157.0, t);
    const vib = spoolT > 0.15 ? Math.sin(t * 18) * 0.012 * spoolT : 0;
    return {
      visible,
      pos: [padX, parkedY + vib, padZ],
      pitch: 0,
      yaw: approachYaw,
      roll: 0,
      rotorRPMScale: 0.06 + spoolT * 0.94,
      speedRatio: 0,
    };
  }

  if (t < 161.5) {
    // Steep liftoff from Mountain Station 112 Helipad & banking valley transit to active fire
    const u = Math.min(1, (t - 157.0) / 4.5);
    const e = u * u * (3 - 2 * u);
    const hx = lerpNum(padX, fireHoverX, e);
    const hz = lerpNum(padZ, fireHoverZ, e);
    const fireDropAlt = sampleTerrainHeight(fireHoverX, fireHoverZ) + 33.5;
    const climbBump = Math.sin(u * Math.PI) * 8.5;
    const hy = lerpNum(parkedY, fireDropAlt, e) + climbBump;
    const turnIn = smoothstep(160.1, 161.5, t);
    return {
      visible,
      pos: [hx, hy, hz],
      pitch: lerpNum(0.13 * Math.sin(u * Math.PI), 0.025, turnIn),
      yaw: lerpAngleRad(approachYaw, hoverStartYaw, turnIn),
      roll: lerpNum(0.18 * Math.sin(u * Math.PI), 0.03, turnIn),
      rotorRPMScale: 1.0,
      speedRatio: Math.sin(u * Math.PI),
    };
  }

  if (t < 167.0) {
    // Hover sweep & Bambi Bucket water release over active firefront
    const u = (t - 161.5) / 5.5;
    const hx = fireHoverX - u * 3.0;
    const hz = fireHoverZ - u * 4.0;
    const hy = sampleTerrainHeight(hx, hz) + 33.5 + Math.sin(t * 2.2) * 0.35;
    const turnOut = smoothstep(165.8, 167.0, t);
    const hoverYaw = lerpNum(hoverStartYaw, hoverEndYaw, u);
    return {
      visible,
      pos: [hx, hy, hz],
      pitch: lerpNum(0.025, 0.09, turnOut),
      yaw: lerpAngleRad(hoverYaw, returnYaw, turnOut),
      roll: lerpNum(0.03, -0.06, turnOut),
      rotorRPMScale: 1.0,
      speedRatio: 0.18 + turnOut * 0.45,
    };
  }

  // Depart empty back toward Mountain 112 Base crest
  const u = Math.min(1, (t - 167.0) / 15.0);
  const hx = lerpNum(11.5, padX, Math.min(1, u * 1.12));
  const hz = lerpNum(71.0, padZ, Math.min(1, u * 1.12));
  const baseAlt = sampleTerrainHeight(11.5, 71.0) + 34.0;
  const hy = lerpNum(baseAlt, parkedY + 26.0, u) + Math.sin(u * Math.PI) * 16.0;
  return {
    visible,
    pos: [hx, hy, hz],
    pitch: 0.11 * (1 - u * 0.5),
    yaw: returnYaw,
    roll: -0.11 * Math.sin(u * Math.PI),
    rotorRPMScale: 1.0,
    speedRatio: 0.85,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function mixNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function posRel(x: number, yAboveGround: number, z: number): [number, number, number] {
  return [x, sampleTerrainHeight(x, z) + yAboveGround, z];
}

export const CINEMATIC_CAMERA_KEYFRAMES: CameraKeyframe[] = [
  // ACT 1 (0–24s): Aerial pine canopies -> shimmering woodland lake -> descending to sunlit glade
  { time: 0.0, pos: posRel(-42, 62, 205), target: posRel(6, 12, 92) },
  { time: 10.0, pos: posRel(10.0, 26.0, 120.0), target: posRel(15.2, 1.0, 102.0) },
  { time: 14.0, pos: posRel(8.8, 5.2, 111.2), target: posRel(15.5, 0.4, 102.0) },
  { time: 18.0, pos: posRel(9.4, 3.1, 106.2), target: posRel(15.2, 0.5, 101.8) },
  { time: 24.0, pos: posRel(-6.0, 4.4, 124.0), target: posRel(-22.0, 1.4, 140.0) },

  // ACT 2 (24–60s): SUV arrives on lane -> doors open -> unload gear -> BBQ & happy picnic
  { time: 29.5, pos: posRel(1.8, 4.0, 117.5), target: posRel(-10.2, 1.35, 107.2) },
  { time: 33.0, pos: posRel(2.5, 3.5, 110), target: posRel(-8.8, 1.35, 103.5) },
  { time: 42.5, pos: posRel(-1.2, 3.8, 111.5), target: posRel(0.4, 1.2, 98.8) },
  { time: 45.5, pos: posRel(8.6, 2.8, 103.5), target: posRel(3.8, 1.15, 97.2) },
  { time: 49.5, pos: posRel(5.8, 3.0, 106.5), target: posRel(11.6, 1.0, 100.8) },
  { time: 52.0, pos: posRel(11.6, 2.6, 102.8), target: posRel(4.0, 1.15, 97.4) },
  { time: 60.0, pos: posRel(9.4, 2.4, 101.6), target: posRel(3.2, 1.05, 98.0) },

  // ACT 3 (60–92s): Full cleanup -> SUV K-turn reverse & drive-off -> return to embers
  { time: 68.0, pos: posRel(8.8, 2.9, 104.2), target: posRel(2.6, 1.0, 98.2) },
  { time: 75.0, pos: posRel(1.2, 3.4, 107.2), target: posRel(-8.8, 1.35, 103.5) },
  { time: 78.2, pos: posRel(2.2, 4.2, 118.5), target: posRel(-7.4, 1.3, 108.5) },
  { time: 80.5, pos: posRel(-1.0, 4.4, 121.0), target: posRel(-9.2, 1.35, 112.5) },
  { time: 82.5, pos: posRel(-3.5, 4.4, 116.5), target: posRel(-14.5, 1.35, 120.0) },
  { time: 85.5, pos: posRel(-5.5, 4.8, 122.0), target: posRel(-22.5, 1.3, 144.0) },
  { time: 92.0, pos: posRel(7.6, 2.5, 101.5), target: posRel(5.8, 0.75, 96.2) },

  // ACT 4 (92–114s): Push onto glowing BBQ/embers -> wind ember arcs to dry grass -> smoke -> flames
  { time: 96.0, pos: posRel(7.4, 1.55, 98.6), target: posRel(5.8, 0.78, 96.2) },
  { time: 100.0, pos: posRel(12.2, 2.3, 96.2), target: posRel(8.4, 0.65, 89.2) },
  { time: 107.0, pos: posRel(12.6, 2.1, 95.4), target: posRel(8.4, 0.65, 89.2) },
  { time: 114.0, pos: posRel(15.2, 4.2, 95.5), target: posRel(10.5, 1.8, 84.0) },

  // ACT 5 (114–144s): Escaping wildfire uphill -> dramatic smoke column -> wide mountain firefront aerial
  { time: 123.0, pos: posRel(2.5, 11.5, 102.0), target: posRel(12.5, 4.2, 77.5) },
  { time: 133.5, pos: posRel(16.0, 38.0, 118.0), target: posRel(13.5, 8.0, 73.0) },
  { time: 144.0, pos: posRel(-16.0, 40.0, 128.0), target: posRel(12.0, 8.0, 74.0) },

  // ACT 6 (144–176s): Fire Engine convoy -> Mountain Radio Station & 112 Helipad Liftoff -> Water Drop -> Empty Departure -> Ground Hoses
  { time: 152.5, pos: posRel(-3.5, 3.2, 114.0), target: posRel(-11.2, 1.5, 103.5) },
  {
    time: 155.4,
    pos: [STATION_POS[0] + 28.5, STATION_PAD_BASE_Y + 19.5, STATION_POS[1] + 28.5],
    target: [STATION_POS[0] - 1.0, STATION_PAD_BASE_Y + 8.5, STATION_POS[1] + 0.5],
  },
  {
    time: 158.6,
    pos: [STATION_POS[0] + 29.0, STATION_PAD_BASE_Y + 21.0, STATION_POS[1] + 32.0],
    target: [STATION_POS[0] - 6.0, STATION_PAD_BASE_Y + 14.5, STATION_POS[1] + 8.0],
  },
  { time: 161.0, pos: posRel(26.0, 42.0, 106.0), target: [21.0, 44.5, 69.0] },
  { time: 162.5, pos: posRel(22.5, 39.5, 102.0), target: posRel(13.2, 27.5, 73.5) },
  { time: 165.4, pos: posRel(21.0, 41.0, 101.0), target: posRel(12.2, 25.0, 72.5) },
  { time: 167.8, pos: [24.0, 43.5, 84.0], target: [15.5, 38.5, 66.0] },
  { time: 171.0, pos: posRel(-4.2, 3.5, 101.8), target: posRel(5.2, 1.7, 86.0) },
  { time: 175.5, pos: posRel(-2.5, 3.8, 100.5), target: posRel(7.0, 1.8, 84.0) },

  // ACT 7 (176–190s): Firefighters inspect burnt ground -> slow aerial contrast reveal (burned scar vs living forest)
  { time: 181.5, pos: posRel(4.5, 3.4, 94.0), target: posRel(10.0, 1.4, 78.0) },
  { time: 188.5, pos: posRel(-18.0, 48.0, 128.0), target: posRel(16.0, 9.0, 62.0) },
  { time: 190.0, pos: posRel(-22.0, 46.0, 146.0), target: posRel(8.0, 12.0, 56.0) },

  // ACT 8 (190–200s): Slow serene pull to platform hero angle beneath fade to black & final message
  { time: 196.0, pos: posRel(-16.0, 47.0, 138.0), target: posRel(5.0, 13.5, 46.0) },
  {
    time: 200.0,
    pos: [...DEFAULT_CAMERA_POSITION],
    target: [...DEFAULT_CAMERA_TARGET],
  },
];

const scratchPosA = new Vector3();
const scratchPosB = new Vector3();
const scratchTgtA = new Vector3();
const scratchTgtB = new Vector3();

export function evaluateCinematicCamera(tSec: number): {
  pos: [number, number, number];
  target: [number, number, number];
} {
  const t = Math.max(0, Math.min(200.0, tSec));
  const frames = CINEMATIC_CAMERA_KEYFRAMES;

  let i = 0;
  while (i < frames.length - 2 && t >= frames[i + 1].time) {
    i++;
  }

  const f0 = frames[Math.max(0, i - 1)];
  const f1 = frames[i];
  const f2 = frames[Math.min(frames.length - 1, i + 1)];
  const f3 = frames[Math.min(frames.length - 1, i + 2)];

  const span = Math.max(0.001, f2.time - f1.time);
  const rawU = Math.max(0, Math.min(1, (t - f1.time) / span));
  const u = rawU * rawU * (3 - 2 * rawU);

  const catmull = (v0: number, v1: number, v2: number, v3: number, s: number) => {
    const s2 = s * s;
    const s3 = s2 * s;
    return (
      0.5 *
      (2 * v1 +
        (-v0 + v2) * s +
        (2 * v0 - 5 * v1 + 4 * v2 - v3) * s2 +
        (-v0 + 3 * v1 - 3 * v2 + v3) * s3)
    );
  };

  scratchPosA.set(f1.pos[0], f1.pos[1], f1.pos[2]);
  scratchPosB.set(f2.pos[0], f2.pos[1], f2.pos[2]);
  scratchTgtA.set(f1.target[0], f1.target[1], f1.target[2]);
  scratchTgtB.set(f2.target[0], f2.target[1], f2.target[2]);

  const cx = mixNum(
    scratchPosA.lerp(scratchPosB, u).x,
    catmull(f0.pos[0], f1.pos[0], f2.pos[0], f3.pos[0], u),
    0.58
  );
  const cy = mixNum(
    f1.pos[1] + (f2.pos[1] - f1.pos[1]) * u,
    catmull(f0.pos[1], f1.pos[1], f2.pos[1], f3.pos[1], u),
    0.58
  );
  const cz = mixNum(
    f1.pos[2] + (f2.pos[2] - f1.pos[2]) * u,
    catmull(f0.pos[2], f1.pos[2], f2.pos[2], f3.pos[2], u),
    0.58
  );

  const floorY = sampleTerrainHeight(cx, cz);
  const safeY = Math.max(floorY + 1.35, cy);

  const tx = catmull(f0.target[0], f1.target[0], f2.target[0], f3.target[0], u);
  const ty = catmull(f0.target[1], f1.target[1], f2.target[1], f3.target[1], u);
  const tz = catmull(f0.target[2], f1.target[2], f2.target[2], f3.target[2], u);

  return {
    pos: [cx, safeY, cz],
    target: [tx, ty, tz],
  };
}

export function evaluateCinematicStory(tSec: number): CinematicStoryState {
  const t = Math.max(0, Math.min(200.0, tSec));

  let sceneNumber: CinematicStoryState['sceneNumber'] = 1;
  if (t >= 190.0) sceneNumber = 8;
  else if (t >= 176.0) sceneNumber = 7;
  else if (t >= 144.0) sceneNumber = 6;
  else if (t >= 114.0) sceneNumber = 5;
  else if (t >= 92.0) sceneNumber = 4;
  else if (t >= 60.0) sceneNumber = 3;
  else if (t >= 24.0) sceneNumber = 2;

  const titleOpacity = smoothstep(2.5, 4.5, t) * (1 - smoothstep(9.0, 11.5, t));

  // Act 2–3: SUV Arrival -> Park -> Doors & Tailgate Open -> Unload -> Picnic -> Cleanup -> Leave
  const suvVisible = t >= 23.5 && t <= 86.5;
  const carArrivalT = smoothstep(24.0, 33.2, t);
  const carDepartureT = smoothstep(76.0, 86.0, t);

  const openArrive = smoothstep(33.3, 34.6, t) * (1 - smoothstep(43.5, 45.5, t));
  const openPack = smoothstep(63.8, 65.4, t) * (1 - smoothstep(74.5, 75.7, t));
  const suvDoorsOpenT = Math.max(openArrive, openPack);
  const suvTailgateOpenT = Math.max(
    smoothstep(33.3, 34.7, t) * (1 - smoothstep(43.2, 45.2, t)),
    smoothstep(64.2, 65.8, t) * (1 - smoothstep(74.4, 75.6, t))
  );

  const setupStageT = smoothstep(35.0, 45.0, t);
  const bbqActiveT = smoothstep(45.2, 48.2, t) * (1 - smoothstep(66.0, 68.0, t));

  const familyVisible = t >= 34.4 && t <= 74.5;
  const familyAlpha =
    smoothstep(34.4, 35.1, t) * (1 - smoothstep(73.8, 74.4, t));

  const cleanupStageT = smoothstep(60.0, 71.5, t);
  const blanketFoldT = smoothstep(67.2, 70.6, t);
  const familyDepartureT = smoothstep(64.6, 74.2, t);

  const windIntensity =
    mixNum(0.18, 0.94, smoothstep(92.0, 108.0, t)) *
    mixNum(1.0, 0.45, smoothstep(172.0, 192.0, t));

  // Coals ignite right after Father arrives at the grill/campfire (t = 45.2s) & stay smoldering!
  const campfireLevel =
    smoothstep(45.2, 48.2, t) *
    mixNum(1.0, 0.78, smoothstep(62.0, 92.0, t)) *
    mixNum(1.0, 0.16, smoothstep(138.0, 178.0, t));

  const emberFlightT =
    t >= 96.2 && t <= 100.0 ? (t - 96.2) / 3.8 : t > 100.0 ? 1 : 0;
  const emberLanded = t >= 100.0;

  // Gradual First Spark: dry vegetation smolders first (100..105s) -> small flames -> spreads
  const grassSmolderT = emberLanded
    ? smoothstep(100.0, 106.0, t) * (1 - smoothstep(118.0, 128.0, t))
    : 0;
  const grassIgnitionActive = t >= 100.0;
  const grassFireIntensity = emberLanded
    ? smoothstep(102.8, 111.0, t) * (1 - smoothstep(158.0, 168.0, t))
    : 0;

  const wildfireActive = emberLanded && t <= 190.0;
  const rawGrowth = emberLanded ? smoothstep(102.5, 134.0, t) : 0;
  const heliSuppression = smoothstep(162.5, 168.5, t) * 0.56;
  const groundSuppression = smoothstep(169.0, 175.8, t) * 0.36;
  const aftermathDamp = smoothstep(175.8, 180.0, t) * 0.08;
  const wildfireScale = Math.max(
    0.0,
    rawGrowth * (1 - heliSuppression - groundSuppression - aftermathDamp)
  );
  const wildfireChar = emberLanded ? smoothstep(104.0, 140.0, t) : 0;

  // Act 6 Mountain Station Dispatch, Helicopter Water State Machine & Ground Crew Response
  const stationDispatchActive = t >= 150.0 && t <= 165.0;
  const heliActive = t >= 144.0 && t <= 183.0;
  const heliFlightT = Math.max(0, Math.min(1, (t - 157.0) / 25.0));
  const waterDropT = t >= 162.0 && t <= 165.6 ? (t - 162.0) / 3.6 : 0;
  const bucketFillLevel =
    t < 162.0 ? 1.0 : t < 165.6 ? Math.max(0, 1.0 - (t - 162.0) / 3.6) : 0.0;
  const dumpValveOpen =
    t >= 162.0 && t <= 165.8 ? Math.sin(((t - 162.0) / 3.8) * Math.PI) : 0.0;
  const heliWaterState: HeliWaterState =
    t < 157.0
      ? 'staged_full'
      : t < 162.0
      ? 'approaching_full'
      : t < 165.6
      ? 'releasing'
      : t < 167.2
      ? 'empty'
      : 'returning_empty';
  const suppressionSteam = Math.max(
    t >= 162.5 && t <= 169.0 ? Math.sin(((t - 162.5) / 6.5) * Math.PI) : 0,
    t >= 169.0 && t <= 176.5 ? Math.sin(((t - 169.0) / 7.5) * Math.PI) * 0.72 : 0
  );

  const truckArrivalT = smoothstep(144.0, 153.0, t);
  const truckDoorsOpenT =
    smoothstep(153.2, 155.2, t) * (1 - smoothstep(188.6, 190.2, t));
  const crewAdvanceT = smoothstep(154.4, 162.4, t);
  const crewInspectT = smoothstep(175.6, 179.8, t);
  const crewBoardT = smoothstep(180.0, 188.6, t);
  const groundCrewsActive = t >= 154.2 && t < 188.8;
  const hoseStreamLevel =
    t >= 167.5 && t <= 176.0
      ? smoothstep(167.5, 169.0, t) * (1 - smoothstep(174.5, 176.0, t))
      : 0;

  const godRaysOpacity =
    (1 - smoothstep(95.0, 130.0, t) * 0.65) * (1 - smoothstep(189.0, 193.0, t));
  const sunWarmth =
    1 - smoothstep(105.0, 135.0, t) * 0.42 + smoothstep(175.0, 189.0, t) * 0.25;

  const fadeToBlackT = smoothstep(190.0, 193.2, t);
  const messageLine1Opacity =
    smoothstep(192.2, 194.0, t) * (1 - smoothstep(198.2, 199.8, t));
  const messageLine2Opacity =
    smoothstep(194.2, 195.8, t) * (1 - smoothstep(198.2, 199.8, t));
  const handoverFadeOut = smoothstep(198.4, 200.0, t);

  return {
    sceneNumber,
    titleOpacity,
    suvVisible,
    carArrivalT,
    carDepartureT,
    suvDoorsOpenT,
    suvTailgateOpenT,
    setupStageT,
    bbqActiveT,
    familyVisible,
    familyAlpha,
    cleanupStageT,
    blanketFoldT,
    familyDepartureT,
    windIntensity,
    campfireLevel,
    emberFlightT,
    emberLanded,
    grassSmolderT,
    grassIgnitionActive,
    grassFireIntensity,
    wildfireActive,
    stationDispatchActive,
    wildfireScale,
    wildfireChar,
    heliActive,
    heliFlightT,
    heliWaterState,
    bucketFillLevel,
    dumpValveOpen,
    waterDropT,
    suppressionSteam,
    truckArrivalT,
    truckDoorsOpenT,
    crewAdvanceT,
    crewInspectT,
    crewBoardT,
    groundCrewsActive,
    hoseStreamLevel,
    godRaysOpacity,
    sunWarmth,
    fadeToBlackT,
    messageLine1Opacity,
    messageLine2Opacity,
    handoverFadeOut,
  };
}

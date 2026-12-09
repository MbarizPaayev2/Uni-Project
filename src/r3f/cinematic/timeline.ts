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

import { CatmullRomCurve3, Vector3 } from 'three';
import {
  DEFAULT_CAMERA_POSITION,
  DEFAULT_CAMERA_TARGET,
} from '@/r3f/camera/cameraConstants';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';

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
  wildfireActive: boolean;
  wildfireScale: number;
  wildfireChar: number;
  heliActive: boolean;
  heliFlightT: number;
  waterDropT: number;
  suppressionSteam: number;
  truckArrivalT: number;
  truckDoorsOpenT: number;
  crewAdvanceT: number;
  crewInspectT: number;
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

// The SUV drives down the access road, stops past the clearing entrance and
// reverses into its spot, so it ends up parked with the boot toward the camp
// and the nose toward the road (it used to arrive nose-first and then flip
// 180° in a single frame when it parked).
export const SUV_PARKED_POS: [number, number, number] = [
  -3.8,
  sampleTerrainHeight(-3.8, 101.0),
  101.0,
];

const flat = (pts: Array<[number, number]>) => pts.map(([x, z]) => new Vector3(x, 0, z));

/** Forward along the road until just past the clearing entrance. */
export const SUV_ARRIVE_CURVE = new CatmullRomCurve3(
  flat([
    [-36.0, 185],
    [-25.0, 149],
    [-16.2, 122],
    [-13.8, 110],
    [-13.7, 102],
    [-14.0, 95.5],
  ])
);
/** Reversing from the road into the parking spot. */
export const SUV_REVERSE_CURVE = new CatmullRomCurve3(
  flat([
    [-14.0, 95.5],
    [-13.6, 99.4],
    [-11.2, 102.4],
    [-7.4, 103.3],
    [SUV_PARKED_POS[0], SUV_PARKED_POS[2]],
  ])
);
/** Driving away, nose first, back up the road. */
export const SUV_DEPART_CURVE = new CatmullRomCurve3(
  flat([
    [SUV_PARKED_POS[0], SUV_PARKED_POS[2]],
    [-7.4, 103.4],
    [-11.2, 105.3],
    [-13.8, 110],
    [-16.2, 122],
    [-25.0, 149],
    [-36.0, 185],
  ])
);
const departStart = SUV_DEPART_CURVE.getPoint(0);
const departAhead = SUV_DEPART_CURVE.getPoint(0.01);
/** Heading of the parked SUV (nose toward the road). */
export const SUV_PARK_YAW = Math.atan2(departAhead.x - departStart.x, departAhead.z - departStart.z);

/** Car timing: forward arrival, stop, reverse in, park, leave. */
export const SUV_TIMES = {
  arriveStart: 24.0,
  arriveEnd: 30.4,
  reverseStart: 30.9,
  reverseEnd: 33.7,
  departStart: 76.0,
  departEnd: 86.0,
};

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
  // ACT 1 (0–24s): Aerial pine canopies -> shimmering forest pond -> descending to sunlit glade
  { time: 0.0, pos: posRel(-42, 62, 205), target: posRel(6, 12, 92) },
  { time: 10.0, pos: posRel(26, 28, 146), target: posRel(12, 3.0, 102) },
  { time: 14.0, pos: posRel(10.5, 8.2, 113.5), target: posRel(15.2, 0.5, 102.0) },
  { time: 18.0, pos: posRel(8.5, 4.8, 107.0), target: posRel(14.5, 0.6, 101.5) },
  { time: 24.0, pos: posRel(-2, 5.2, 118), target: posRel(-12, 1.5, 112) },

  // ACT 2 (24–60s): SUV arrives on lane -> doors open -> unload gear -> BBQ & happy picnic
  { time: 33.0, pos: posRel(4.5, 3.4, 109.0), target: posRel(-4.6, 1.2, 101.4) },
  { time: 43.0, pos: posRel(-0.6, 2.7, 105.8), target: posRel(1.6, 1.0, 98.2) },
  { time: 52.0, pos: posRel(11.6, 2.6, 102.8), target: posRel(4.0, 1.15, 97.4) },
  { time: 60.0, pos: posRel(9.4, 2.4, 101.6), target: posRel(3.2, 1.05, 98.0) },

  // ACT 3 (60–92s): Full cleanup -> SUV tailgate/doors close -> follow car departing -> return to embers
  { time: 68.0, pos: posRel(8.8, 2.9, 104.2), target: posRel(2.6, 1.0, 98.2) },
  { time: 75.0, pos: posRel(3.6, 3.2, 107.0), target: posRel(-4.2, 1.25, 101.6) },
  { time: 83.5, pos: posRel(-11.0, 4.2, 110.0), target: posRel(-22.0, 1.3, 142.0) },
  { time: 92.0, pos: posRel(7.6, 2.5, 101.5), target: posRel(5.8, 0.75, 96.2) },

  // ACT 4 (92–114s): Push onto glowing BBQ/embers -> wind ember arcs to dry grass -> smoke -> flames
  { time: 96.0, pos: posRel(7.4, 1.55, 98.6), target: posRel(5.8, 0.78, 96.2) },
  { time: 100.0, pos: posRel(12.2, 2.3, 96.2), target: posRel(8.4, 0.65, 89.2) },
  { time: 107.0, pos: posRel(12.6, 2.1, 95.4), target: posRel(8.4, 0.65, 89.2) },
  { time: 114.0, pos: posRel(15.2, 4.2, 95.5), target: posRel(10.5, 1.8, 84.0) },

  // ACT 5 (114–144s): Escaping wildfire uphill -> dramatic smoke column -> wide mountain firefront aerial
  { time: 123.0, pos: posRel(19.5, 9.5, 98.0), target: posRel(12.5, 4.0, 78.0) },
  { time: 133.5, pos: posRel(28.0, 38.0, 114.0), target: posRel(14.5, 10.0, 72.0) },
  { time: 144.0, pos: posRel(-16.0, 40.0, 128.0), target: posRel(12.0, 8.0, 74.0) },

  // ACT 6 (144–176s): Fire Engine convoy arrival -> cab doors open -> Helicopter drop -> Ground hoses
  { time: 152.5, pos: posRel(-3.5, 3.2, 114.0), target: posRel(-11.2, 1.5, 103.5) },
  { time: 160.0, pos: posRel(-2.2, 3.6, 106.5), target: posRel(-8.8, 1.4, 98.5) },
  { time: 166.0, pos: posRel(20.0, 44.0, 106.0), target: posRel(12.5, 22.0, 74.0) },
  { time: 175.5, pos: posRel(-16.5, 4.8, 124.0), target: posRel(-2.5, 2.5, 88.0) },

  // ACT 7 (176–190s): Firefighters inspect burnt ground -> slow aerial contrast reveal (charred vs green)
  { time: 181.5, pos: posRel(4.5, 3.4, 94.0), target: posRel(10.0, 1.4, 78.0) },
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
  const carArrivalT = smoothstep(24.0, 33.7, t);
  const carDepartureT = smoothstep(76.0, 86.0, t);

  const openArrive = smoothstep(33.4, 35.4, t) * (1 - smoothstep(43.5, 45.8, t));
  const openPack = smoothstep(64.5, 66.8, t) * (1 - smoothstep(74.8, 76.0, t));
  const suvDoorsOpenT = Math.max(openArrive, openPack);
  const suvTailgateOpenT = Math.max(
    smoothstep(33.4, 35.5, t) * (1 - smoothstep(43.2, 45.4, t)),
    smoothstep(65.0, 67.2, t) * (1 - smoothstep(74.6, 75.8, t))
  );

  const setupStageT = smoothstep(35.0, 45.0, t);
  // Father lights the fire pit (~49 s) and then the grill (~52 s)
  const bbqActiveT = smoothstep(52.2, 54.5, t) * (1 - smoothstep(59.6, 61.6, t));

  const familyVisible = t >= 34.0 && t <= 76.2;
  const familyAlpha =
    smoothstep(34.0, 35.2, t) * (1 - smoothstep(74.8, 75.6, t));

  const cleanupStageT = smoothstep(60.0, 72.0, t);
  const blanketFoldT = smoothstep(68.5, 72.2, t);
  const familyDepartureT = smoothstep(69.5, 75.2, t);

  const windIntensity =
    mixNum(0.18, 0.94, smoothstep(92.0, 108.0, t)) *
    mixNum(1.0, 0.45, smoothstep(172.0, 192.0, t));

  // Coals ignite during Act 2 setup & stay actively smoldering/burning after family departs!
  const campfireLevel =
    smoothstep(49.3, 52.5, t) *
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

  // Act 6 Helicopter & Ground Crew Response
  const heliActive = t >= 157.0 && t <= 182.0;
  const heliFlightT = Math.max(0, Math.min(1, (t - 157.0) / 25.0));
  const waterDropT = t >= 162.0 && t <= 166.5 ? (t - 162.0) / 4.5 : 0;
  const suppressionSteam = Math.max(
    t >= 162.5 && t <= 168.5 ? Math.sin(((t - 162.5) / 6.0) * Math.PI) : 0,
    t >= 169.0 && t <= 176.5 ? Math.sin(((t - 169.0) / 7.5) * Math.PI) * 0.72 : 0
  );

  const truckArrivalT = smoothstep(144.0, 153.0, t);
  const truckDoorsOpenT =
    smoothstep(153.2, 155.4, t) * (1 - smoothstep(184.0, 188.0, t));
  const crewAdvanceT = smoothstep(154.5, 161.0, t);
  const crewInspectT = smoothstep(176.0, 184.0, t);
  const groundCrewsActive = t >= 154.0 && t < 194.0;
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
    wildfireScale,
    wildfireChar,
    heliActive,
    heliFlightT,
    waterDropT,
    suppressionSteam,
    truckArrivalT,
    truckDoorsOpenT,
    crewAdvanceT,
    crewInspectT,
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

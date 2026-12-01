// ============================================================
// Deterministic 44-Second 8-Scene Cinematic Timeline & Camera Rig Spline
// Grounded directly on our sunlit forest clearing [x: 4, z: 98]
// transitioning seamlessly into DEFAULT_CAMERA_POSITION [-14, y+15, 134].
// ============================================================

import { Vector3 } from 'three';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import {
  DEFAULT_CAMERA_POSITION,
  DEFAULT_CAMERA_TARGET,
} from '@/r3f/camera/cameraConstants';

export const PICNIC_CENTER_X = 4.0;
export const PICNIC_CENTER_Z = 98.0;
export const CAMPFIRE_POS: [number, number, number] = [
  5.6,
  sampleTerrainHeight(5.6, 97.2),
  97.2,
];
export const SUV_PARKED_POS: [number, number, number] = [
  -13.0,
  sampleTerrainHeight(-13.0, 107.0),
  107.0,
];
export const EMBER_LANDING_POS: [number, number, number] = [
  8.8,
  sampleTerrainHeight(8.8, 89.0),
  89.0,
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function mixNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface CameraKeyframe {
  time: number;
  pos: [number, number, number];
  target: [number, number, number];
}

function posRel(x: number, yAboveGround: number, z: number): [number, number, number] {
  return [x, sampleTerrainHeight(x, z) + yAboveGround, z];
}

export const CINEMATIC_CAMERA_KEYFRAMES: CameraKeyframe[] = [
  // Scene 01 (0-6s): Sweeping drone glide above 26m pine canopies descending into picnic glade
  { time: 0.0, pos: posRel(-34, 58, 198), target: posRel(4, 10, 96) },
  { time: 3.5, pos: posRel(-16, 40, 146), target: posRel(4, 4.0, 98) },
  { time: 6.0, pos: posRel(9.8, 4.6, 108.8), target: posRel(4.2, 1.4, 98) },

  // Scene 02 (6-12s): Warm family picnic arc & close view on grilling/campfire
  { time: 9.2, pos: posRel(13.5, 3.1, 103.5), target: posRel(4.5, 1.1, 97.5) },
  { time: 12.0, pos: posRel(9.8, 2.5, 100.8), target: posRel(3.2, 1.1, 98.2) },

  // Scene 03 (12-17.5s): Follow family leaving toward SUV -> pan & push back onto neglected fire
  { time: 14.8, pos: posRel(-2.5, 3.8, 116.5), target: posRel(-13.5, 1.5, 109) },
  { time: 16.3, pos: posRel(4.2, 3.2, 110.0), target: posRel(5.6, 0.7, 97.2) },
  { time: 17.5, pos: posRel(7.6, 1.4, 99.6), target: posRel(5.8, 0.45, 97.0) },

  // Scene 04 (17.5-23s): Ember blown into dry grass -> creeps up toward dry pine trunks
  { time: 19.6, pos: posRel(13.8, 2.7, 99.0), target: posRel(8.2, 0.8, 89.2) },
  { time: 21.2, pos: posRel(15.2, 3.6, 97.5), target: posRel(9.8, 1.4, 85.0) },
  { time: 23.0, pos: posRel(16.0, 5.2, 95.0), target: posRel(10.0, 3.2, 83.0) },

  // Scene 05 (23-29s): Dramatic ascending crane shot above canopies revealing wildfire scale
  { time: 26.2, pos: posRel(22.0, 40.0, 108.0), target: posRel(12.5, 9.0, 76.0) },
  { time: 29.0, pos: posRel(32.0, 52.0, 120.0), target: posRel(13.5, 13.0, 74.0) },

  // Scene 06 (29-35s): Hero aviation framing above crowns — Rescue Helicopter water deluge
  { time: 31.5, pos: posRel(35.0, 50.0, 104.0), target: posRel(13.5, 29.0, 74.0) },
  { time: 35.0, pos: posRel(18.0, 44.0, 106.0), target: posRel(11.5, 22.0, 74.0) },

  // Scene 07 (35-40s): Convoy arrival down forest road corridor — Fire Engines & Crews
  { time: 37.5, pos: posRel(-18.2, 4.6, 127.5), target: posRel(-7.0, 2.5, 96.0) },
  { time: 40.0, pos: posRel(-19.0, 15.5, 132.5), target: posRel(-2.0, 5.5, 86.0) },

  // Scene 08 (40-44s): Rise smoothly straight into canonical Simulation Camera Framing
  {
    time: 42.6,
    pos: [
      mixNum(-22, DEFAULT_CAMERA_POSITION[0], 0.65),
      mixNum(sampleTerrainHeight(-22, 132) + 20, DEFAULT_CAMERA_POSITION[1], 0.65),
      mixNum(132, DEFAULT_CAMERA_POSITION[2], 0.65),
    ],
    target: [
      mixNum(6, DEFAULT_CAMERA_TARGET[0], 0.65),
      mixNum(16, DEFAULT_CAMERA_TARGET[1], 0.65),
      mixNum(45, DEFAULT_CAMERA_TARGET[2], 0.65),
    ],
  },
  {
    time: 44.0,
    pos: [...DEFAULT_CAMERA_POSITION],
    target: [...DEFAULT_CAMERA_TARGET],
  },
];

const scratchPosA = new Vector3();
const scratchPosB = new Vector3();
const scratchTgtA = new Vector3();
const scratchTgtB = new Vector3();

/**
 * Evaluates smooth Hermite-eased camera pose at story time t [0..44s],
 * clamping above terrain surface cleanly to never clip hills.
 */
export function evaluateCinematicCamera(tSec: number): {
  pos: [number, number, number];
  target: [number, number, number];
} {
  const t = Math.max(0, Math.min(44.0, tSec));
  const frames = CINEMATIC_CAMERA_KEYFRAMES;

  let i = 0;
  while (i < frames.length - 2 && t >= frames[i + 1].time) {
    i++;
  }
  const f0 = frames[i];
  const f1 = frames[Math.min(frames.length - 1, i + 1)];
  const span = Math.max(0.001, f1.time - f0.time);
  const alpha = Math.max(0, Math.min(1, (t - f0.time) / span));
  // Smooth ease blend across segment boundaries
  const eased = alpha * alpha * (3 - 2 * alpha);

  scratchPosA.set(...f0.pos);
  scratchPosB.set(...f1.pos);
  scratchTgtA.set(...f0.target);
  scratchTgtB.set(...f1.target);

  scratchPosA.lerp(scratchPosB, eased);
  scratchTgtA.lerp(scratchTgtB, eased);

  const ground = sampleTerrainHeight(scratchPosA.x, scratchPosA.z);
  if (scratchPosA.y < ground + 1.2) {
    scratchPosA.y = ground + 1.2;
  }

  return {
    pos: [scratchPosA.x, scratchPosA.y, scratchPosA.z],
    target: [scratchTgtA.x, scratchTgtA.y, scratchTgtA.z],
  };
}

export interface CinematicStoryState {
  sceneNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  familyAlpha: number;
  familyDepartureT: number; // 0 = at picnic, 1 = boarded SUV
  carDepartureT: number;    // 0 = parked, 1 = driven away down forest track
  campfireLevel: number;    // glowing unattended ember -> 0 once burned past
  windIntensity: number;    // 0.15 -> 1.0 gust surge
  emberFlightT: number;     // 0..1 escaping ember flight arc (17.5..19.2s)
  wildfireScale: number;    // 0..1 growing wildfire expansion -> reduced after suppression
  wildfireChar: number;     // 0..1 blackened ground expansion
  heliActive: boolean;
  heliFlightT: number;      // 0..1 approach -> hover -> exit
  waterDropT: number;       // 0..1 active deluge curtain (31.2..34.4s)
  suppressionSteam: number; // 0..1 steam plume burst
  truckArrivalT: number;    // 0..1 fire engines driving up clearing road (35..37s)
  groundCrewsActive: boolean;
  hoseStreamLevel: number;  // 0..1 active hose jets (36.5..40.5s)
  godRaysOpacity: number;
  sunWarmth: number;        // golden -> amber crisis haze -> restored calm
  messageLine1Opacity: number;
  messageLine2Opacity: number;
  handoverFadeOut: number;
}

export function evaluateCinematicStory(t: number): CinematicStoryState {
  const sceneNumber: CinematicStoryState['sceneNumber'] =
    t < 6 ? 1
    : t < 12 ? 2
    : t < 17.5 ? 3
    : t < 23 ? 4
    : t < 29 ? 5
    : t < 35 ? 6
    : t < 40 ? 7
    : 8;

  const familyDepartureT = smoothstep(12.2, 14.9, t);
  const carDepartureT = smoothstep(14.7, 17.8, t);
  const familyAlpha = 1 - smoothstep(14.6, 15.1, t);

  const windIntensity = mixNum(0.18, 0.92, smoothstep(16.5, 25.0, t)) *
    mixNum(1.0, 0.45, smoothstep(37.0, 43.0, t));

  const emberFlightT = t >= 17.6 && t <= 19.3 ? (t - 17.6) / 1.7 : t > 19.3 ? 1 : 0;

  // Campfire stays active/smoldering visibly while wind stokes embers, cools late
  const campfireLevel = mixNum(1.0, 0.65, smoothstep(12.0, 17.5, t)) *
    mixNum(1.0, 0.15, smoothstep(26.0, 34.0, t));

  // Wildfire growth & real knockdown response from Helicopter Drop (32s) + Ground Crews (37s)
  const rawGrowth = smoothstep(19.0, 29.0, t);
  const heliSuppression = smoothstep(32.0, 35.0, t) * 0.55;
  const groundSuppression = smoothstep(36.8, 40.5, t) * 0.34;
  const wildfireScale = Math.max(0.0, rawGrowth * (1 - heliSuppression - groundSuppression));

  const wildfireChar = smoothstep(20.0, 31.0, t);

  const heliActive = t >= 28.5 && t <= 44.0;
  const heliFlightT = Math.max(0, Math.min(1, (t - 28.5) / 15.5));
  const waterDropT = t >= 31.3 && t <= 34.3 ? (t - 31.3) / 3.0 : 0;
  const suppressionSteam =
    Math.max(
      t >= 32.0 && t <= 36.2 ? Math.sin(((t - 32.0) / 4.2) * Math.PI) : 0,
      t >= 37.0 && t <= 41.0 ? Math.sin(((t - 37.0) / 4.0) * Math.PI) * 0.65 : 0
    );

  const truckArrivalT = smoothstep(34.6, 37.0, t);
  const groundCrewsActive = t >= 36.4;
  const hoseStreamLevel =
    t >= 36.6 && t <= 40.8
      ? smoothstep(36.6, 37.1, t) * (1 - smoothstep(40.2, 40.8, t))
      : 0;

  const godRaysOpacity =
    (1 - smoothstep(18.0, 28.0, t) * 0.65) * (1 - smoothstep(42.5, 44.0, t));
  const sunWarmth =
    1 - smoothstep(20.0, 28.0, t) * 0.4 + smoothstep(37.5, 43.0, t) * 0.3;

  const messageLine1Opacity =
    smoothstep(39.8, 40.8, t) * (1 - smoothstep(43.2, 44.0, t));
  const messageLine2Opacity =
    smoothstep(41.0, 41.9, t) * (1 - smoothstep(43.2, 44.0, t));
  const handoverFadeOut = smoothstep(43.0, 44.0, t);

  return {
    sceneNumber,
    familyAlpha,
    familyDepartureT,
    carDepartureT,
    campfireLevel,
    windIntensity,
    emberFlightT,
    wildfireScale,
    wildfireChar,
    heliActive,
    heliFlightT,
    waterDropT,
    suppressionSteam,
    truckArrivalT,
    groundCrewsActive,
    hoseStreamLevel,
    godRaysOpacity,
    sunWarmth,
    messageLine1Opacity,
    messageLine2Opacity,
    handoverFadeOut,
  };
}

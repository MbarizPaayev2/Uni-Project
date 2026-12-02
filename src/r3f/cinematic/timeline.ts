// ============================================================
// Deterministic 45-Second 8-Scene Cinematic Timeline & Camera Spline
// Encodes:
//   - Scenes 01–02: Serene dense woodland & family picnic + BBQ grill
//   - Scene 03: Authentic food/plates/bottles/blanket cleanup -> car departure
//               while leaving campfire embers burning unattended
//   - Scene 04: Lonely smoldering campfire -> wind ember -> synchronized dry grass ignition
//   - Scenes 05–08: Wildfire spread -> Helicopter deluge -> Fire Engine crews -> Recovery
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
  5.8,
  sampleTerrainHeight(5.8, 96.4),
  96.4,
];

export const SUV_PARKED_POS: [number, number, number] = [
  -13.2,
  sampleTerrainHeight(-13.2, 106.5),
  106.5,
];

export const EMBER_LANDING_POS: [number, number, number] = [
  8.6,
  sampleTerrainHeight(8.6, 88.5),
  88.5,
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
  // Scene 01 (0–5.2s): High drone above continuous canopies diving into sunlit clearing
  { time: 0.0, pos: posRel(-34, 58, 198), target: posRel(4, 10, 96) },
  { time: 3.0, pos: posRel(-16, 38, 145), target: posRel(4, 4.0, 98) },
  { time: 5.2, pos: posRel(9.4, 4.2, 106.8), target: posRel(3.8, 1.3, 97.6) },

  // Scene 02 (5.2–11.2s): Family picnic close-up framing table, chairs, BBQ grill & campfire
  { time: 8.2, pos: posRel(11.4, 2.7, 103.0), target: posRel(4.2, 1.15, 97.4) },
  { time: 11.2, pos: posRel(9.2, 2.4, 101.8), target: posRel(3.2, 1.05, 98.2) },

  // Scene 03 (11.2–19.2s): Family cleans table/mat & carries packs -> loads SUV -> car drives off -> lonely campfire
  { time: 13.8, pos: posRel(8.8, 2.9, 104.2), target: posRel(3.1, 1.0, 98.0) },
  { time: 16.0, pos: posRel(0.8, 3.4, 106.5), target: posRel(-11.8, 1.25, 106.0) },
  { time: 17.6, pos: posRel(-8.2, 3.8, 104.0), target: posRel(-19.0, 1.2, 130.0) },
  { time: 19.2, pos: posRel(7.2, 3.0, 106.0), target: posRel(5.8, 0.6, 96.4) },

  // Scene 04 (19.2–25.0s): Slow push onto forgotten campfire -> wind gust -> ember lands & ignites dry grass!
  { time: 21.2, pos: posRel(7.8, 1.65, 99.2), target: posRel(5.8, 0.55, 96.2) },
  { time: 22.8, pos: posRel(12.8, 2.5, 97.5), target: posRel(8.4, 0.75, 89.2) },
  { time: 25.0, pos: posRel(15.2, 4.5, 95.8), target: posRel(10.0, 2.2, 84.0) },

  // Scene 05 (25.0–31.0s): Escalating crane rise cleanly above treetops overlooking roaring crown fire
  { time: 28.0, pos: posRel(22.0, 39.0, 108.0), target: posRel(12.5, 9.0, 76.0) },
  { time: 31.0, pos: posRel(32.0, 50.0, 119.0), target: posRel(13.5, 13.0, 74.0) },

  // Scene 06 (31.0–36.8s): Aerial rescue framing above tree canopy — Helicopter hovering & dropping deluge
  { time: 33.8, pos: posRel(18.0, 46.0, 104.0), target: posRel(13.5, 29.0, 74.0) },
  { time: 36.8, pos: posRel(16.0, 42.0, 108.0), target: posRel(11.5, 22.0, 74.0) },

  // Scene 07 (36.8–41.8s): Track view down open dirt lane as fire engines & hose crews fight flames
  { time: 39.2, pos: posRel(-18.2, 4.6, 127.5), target: posRel(-7.0, 2.5, 96.0) },
  { time: 41.8, pos: posRel(-19.0, 15.5, 132.5), target: posRel(-2.0, 5.5, 86.0) },

  // Scene 08 (41.8–45.0s): Climb smoothly directly into platform DEFAULT_CAMERA_POSITION
  {
    time: 43.4,
    pos: [
      mixNum(-19.0, DEFAULT_CAMERA_POSITION[0], 0.62),
      mixNum(sampleTerrainHeight(-19, 132.5) + 18, DEFAULT_CAMERA_POSITION[1], 0.62),
      mixNum(132.5, DEFAULT_CAMERA_POSITION[2], 0.62),
    ],
    target: [
      mixNum(4, DEFAULT_CAMERA_TARGET[0], 0.62),
      mixNum(14, DEFAULT_CAMERA_TARGET[1], 0.62),
      mixNum(42, DEFAULT_CAMERA_TARGET[2], 0.62),
    ],
  },
  {
    time: 45.0,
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
  const t = Math.max(0, Math.min(45.0, tSec));
  const frames = CINEMATIC_CAMERA_KEYFRAMES;

  let i = 0;
  while (i < frames.length - 2 && t >= frames[i + 1].time) {
    i++;
  }
  const f0 = frames[i];
  const f1 = frames[Math.min(frames.length - 1, i + 1)];
  const span = Math.max(0.001, f1.time - f0.time);
  const alpha = Math.max(0, Math.min(1, (t - f0.time) / span));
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
  cleanupStageT: number;      // 0..1 active food/plates/gear collection (11.2..14.8s)
  blanketFoldT: number;       // 0..1 picnic blanket rolled up into basket (13.8..15.0s)
  familyDepartureT: number;   // 0..1 walking packed gear into SUV (14.5..16.8s)
  carDepartureT: number;      // 0..1 SUV driving out along dirt forest track (16.8..19.8s)
  campfireLevel: number;      // glowing unattended ember & leftover flames -> cools slowly after rain
  windIntensity: number;      // gentle -> gusting -> calming
  emberFlightT: number;       // 0..1 flying ember arc (21.4..23.0s)
  emberLanded: boolean;       // true once t >= 23.0s
  grassIgnitionActive: boolean;
  grassFireIntensity: number; // 0..1 dry grass flare -> transition into wildfire
  wildfireScale: number;      // 0..1 growing wildfire -> reduced cleanly by water & crews
  wildfireChar: number;       // 0..1 blackened ground & grass scorch radius
  heliActive: boolean;
  heliFlightT: number;        // 0..1 helicopter arc (31.0..45.0s)
  waterDropT: number;         // 0..1 active deluge curtain (33.4..36.2s)
  suppressionSteam: number;   // 0..1 steam plume burst
  truckArrivalT: number;      // 0..1 fire engines driving up road lane (36.8..38.8s)
  crewAdvanceT: number;       // 0..1 firefighters jogging from Engine 1 -> bracing (37.8..39.4s)
  groundCrewsActive: boolean;
  hoseStreamLevel: number;    // 0..1 pressurized water jets (39.3..42.4s)
  godRaysOpacity: number;
  sunWarmth: number;
  messageLine1Opacity: number;
  messageLine2Opacity: number;
  handoverFadeOut: number;
}

export function evaluateCinematicStory(t: number): CinematicStoryState {
  const sceneNumber: CinematicStoryState['sceneNumber'] =
    t < 5.2 ? 1
    : t < 11.2 ? 2
    : t < 19.2 ? 3
    : t < 25.0 ? 4
    : t < 31.0 ? 5
    : t < 36.8 ? 6
    : t < 41.8 ? 7
    : 8;

  const cleanupStageT = smoothstep(11.2, 14.8, t);
  const blanketFoldT = smoothstep(13.8, 15.0, t);
  const familyDepartureT = smoothstep(14.5, 16.8, t);
  const familyAlpha = 1 - smoothstep(16.6, 17.0, t);
  const carDepartureT = smoothstep(16.8, 20.0, t);

  const windIntensity =
    mixNum(0.16, 0.94, smoothstep(19.6, 26.8, t)) *
    mixNum(1.0, 0.42, smoothstep(38.0, 44.0, t));

  const emberFlightT =
    t >= 21.4 && t <= 23.0 ? (t - 21.4) / 1.6 : t > 23.0 ? 1 : 0;
  const emberLanded = t >= 23.0;
  const grassIgnitionActive = emberLanded;

  // Campfire remains visually lit & smoldering after family leaves!
  const campfireLevel =
    mixNum(1.0, 0.72, smoothstep(12.0, 20.0, t)) *
    mixNum(1.0, 0.14, smoothstep(29.0, 38.0, t));

  // Initial dry grass burn bursts strictly upon ember touchdown at t=23.0s
  const grassFireIntensity = emberLanded
    ? smoothstep(23.0, 24.4, t) * (1 - smoothstep(32.5, 38.5, t))
    : 0;

  // Main forest wildfire spreads smoothly after grass catches fire -> knocked down by Heli & Crews
  const rawGrowth = emberLanded ? smoothstep(23.0, 31.0, t) : 0;
  const heliSuppression = smoothstep(33.8, 36.8, t) * 0.56;
  const groundSuppression = smoothstep(39.0, 42.2, t) * 0.34;
  const wildfireScale = Math.max(
    0.0,
    rawGrowth * (1 - heliSuppression - groundSuppression)
  );

  const wildfireChar = emberLanded ? smoothstep(23.0, 32.5, t) : 0;

  const heliActive = t >= 30.8 && t <= 45.0;
  const heliFlightT = Math.max(0, Math.min(1, (t - 30.8) / 14.2));
  const waterDropT = t >= 33.4 && t <= 36.2 ? (t - 33.4) / 2.8 : 0;
  const suppressionSteam = Math.max(
    t >= 34.0 && t <= 37.8 ? Math.sin(((t - 34.0) / 3.8) * Math.PI) : 0,
    t >= 39.2 && t <= 42.5 ? Math.sin(((t - 39.2) / 3.3) * Math.PI) * 0.65 : 0
  );

  const truckArrivalT = smoothstep(36.6, 38.8, t);
  const crewAdvanceT = smoothstep(37.8, 39.4, t);
  const groundCrewsActive = t >= 37.8;
  const hoseStreamLevel =
    t >= 39.2 && t <= 42.6
      ? smoothstep(39.2, 39.6, t) * (1 - smoothstep(42.0, 42.6, t))
      : 0;

  const godRaysOpacity =
    (1 - smoothstep(21.0, 30.0, t) * 0.62) * (1 - smoothstep(43.5, 45.0, t));
  const sunWarmth =
    1 - smoothstep(22.0, 30.0, t) * 0.4 + smoothstep(39.0, 44.2, t) * 0.32;

  const messageLine1Opacity =
    smoothstep(41.8, 42.6, t) * (1 - smoothstep(44.2, 45.0, t));
  const messageLine2Opacity =
    smoothstep(42.7, 43.4, t) * (1 - smoothstep(44.2, 45.0, t));
  const handoverFadeOut = smoothstep(44.0, 45.0, t);

  return {
    sceneNumber,
    familyAlpha,
    cleanupStageT,
    blanketFoldT,
    familyDepartureT,
    carDepartureT,
    campfireLevel,
    windIntensity,
    emberFlightT,
    emberLanded,
    grassIgnitionActive,
    grassFireIntensity,
    wildfireScale,
    wildfireChar,
    heliActive,
    heliFlightT,
    waterDropT,
    suppressionSteam,
    truckArrivalT,
    crewAdvanceT,
    groundCrewsActive,
    hoseStreamLevel,
    godRaysOpacity,
    sunWarmth,
    messageLine1Opacity,
    messageLine2Opacity,
    handoverFadeOut,
  };
}

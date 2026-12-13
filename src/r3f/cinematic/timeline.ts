// ============================================================
// MASTER CINEMATIC TIMELINE — THE LAST EMBER (200.0s / 3m20s)
// Deterministic 8-Act environmental disaster film:
//   Act 1 (0–24s):   The Calm Before the Fire (Waterfall, River & Clearing)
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
import { FALLS_HEAD_POOL, riverCenterX, riverWaterY } from '@/r3f/environment/riverMath';

export type HeliWaterState =
  | 'staged'
  | 'filling'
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
  /** Starts a new shot: the camera jumps here instead of gliding. */
  cut?: boolean;
  /** Vertical angle of view, degrees (default 48). */
  fov?: number;
  /** The camera stands still for a moment here. */
  rest?: boolean;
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

// Hard cuts inside Acts 2–3: time passes between shots, as in any edited film
export const CUT_CAMP = 43.6; // family reached the glade, starts pitching the tent
export const CUT_PICNIC = 50.4; // camp is ready, picnic by the river
export const CUT_PACK = 60.0; // plates & bottles go into the basket
export const CUT_FOLD = 64.2; // tent comes down, cloth is folded
export const CUT_LOAD = 68.6; // back at the car

export const CAMPFIRE_POS: [number, number, number] = [
  7.6,
  sampleTerrainHeight(7.6, 95.6),
  95.6,
];

/** The old stump by the river, clear of the fireplace and of everybody's way. */
export const STUMP_POS: [number, number] = [12.9, 98.4];

export const EMBER_LANDING_POS: [number, number, number] = [
  8.4,
  sampleTerrainHeight(8.4, 89.2),
  89.2,
];

/** Flames the three hoses work on, all on the crew's own side of the river. */
export const HOSE_TARGETS: ReadonlyArray<[number, number]> = [
  [2.4, 79.6],
  [8.4, 80.6],
  [-5.2, 80.8],
];
/** 0..1 how much of each of those flames is left: they burn until the water wears them down. */
export function hoseTargetFlame(idx: number, t: number): number {
  return smoothstep(150.0, 158.0, t) * (1 - 0.94 * smoothstep(169.6 + idx * 0.5, 174.6 + idx * 0.4, t)) * (1 - smoothstep(175.6, 177.0, t));
}

export const WILDFIRE_CENTER_X = 14.0;
export const WILDFIRE_CENTER_Z = 72.0;

// Mountain rescue base: terrace top and the helipad centre standing on it
/** Helipad centre relative to the base (x, deck height, z). */
export const HELIPAD_LOCAL: [number, number, number] = [13, 0.35, 5];
const ST_COS = Math.cos(STATION_YAW_RAD);
const ST_SIN = Math.sin(STATION_YAW_RAD);
/** Terrace top: proud of the levelled ground around it. */
export const STATION_BASE_Y = sampleTerrainHeight(STATION_POS[0], STATION_POS[1]) + 0.5;
export const STATION_HELIPAD_WORLD_POS: [number, number, number] = [
  STATION_POS[0] + HELIPAD_LOCAL[0] * ST_COS + HELIPAD_LOCAL[2] * ST_SIN,
  STATION_BASE_Y + HELIPAD_LOCAL[1],
  STATION_POS[1] - HELIPAD_LOCAL[0] * ST_SIN + HELIPAD_LOCAL[2] * ST_COS,
];
// Helicopter landing skids rest 1.42 m below model origin
export const HELI_PAD_ORIGIN_Y = STATION_HELIPAD_WORLD_POS[1] + 1.42;

// Sortie, told in four shots
export const CUT_STATION = 150.8; // helipad: rotors spin up, lift-off
export const CUT_BASE = 152.3;
export const CUT_FALLS = 155.2; // the great waterfall seen from outside
export const CUT_HEADPOOL = 156.4; // bucket comes down on its line into the river above the falls
export const CUT_FIRE = 160.9; // water over the burning forest
export const CUT_CREW = 167.4; // ground crew on the hoses
export const CUT_JET = 171.6; // along one of the jets
export const CUT_FACES = 175.6; // the crew from the front, fire out
export const CUT_REVEAL = 179.8; // after the relief sequence: up and away
const LIFTOFF = 152.7;
/** Over the pool and standing still. */
const HOVER_AT = 157.3;
const WINCH_DOWN = 156.6;
const DIP_START = 158.1;
const DIP_END = 159.5;

/** 0..1 rotor wash on the water above the falls. */
export function headPoolWash(t: number): number {
  return t < CUT_FALLS || t >= CUT_FIRE ? 0 : smoothstep(156.6, 157.6, t) * (1 - smoothstep(159.8, 160.9, t));
}
/** Water streaming off the bucket after it leaves the pool. */
export function bucketDrip(t: number): number {
  return smoothstep(DIP_END, DIP_END + 0.3, t) * (1 - smoothstep(160.6, 162.0, t));
}

/** Long line between the belly hook and the bucket shackle. */
export const BUCKET_LINE = 8;
/** Belly hook, and bucket valve, measured down from their own origins. */
export const HELI_HOOK_DROP = 0.9;
export const BUCKET_HEIGHT = 2.6;

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function lerpAngleRad(a: number, b: number, t: number): number {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * Math.max(0, Math.min(1, t));
}

const FIRE_HOVER = { x: 14.5, z: 75.0 };

export function evaluateHelicopterPose(tSec: number): HelicopterPose {
  const t = Math.max(0, Math.min(200.0, tSec));
  const visible = t >= 144.0 && t <= 183.0;
  const [padX, , padZ] = STATION_HELIPAD_WORLD_POS;
  const [poolX, poolY, poolZ] = FALLS_HEAD_POOL;
  const yawToFalls = Math.atan2(poolX - padX, poolZ - padZ);

  if (t < CUT_FALLS) {
    // On the pad; rotors spin up, then a vertical lift that tips into forward flight
    const spool = smoothstep(CUT_STATION - 0.8, LIFTOFF, t);
    const u = Math.max(0, (t - LIFTOFF) / (CUT_FALLS - LIFTOFF));
    const rise = u * u * (3 - 2 * u);
    const go = Math.pow(Math.max(0, (u - 0.35) / 0.65), 2);
    const vib = spool > 0.15 && u < 0.1 ? Math.sin(t * 18) * 0.01 * spool : 0;
    return {
      visible,
      pos: [
        padX + Math.sin(yawToFalls) * go * 22,
        HELI_PAD_ORIGIN_Y + vib + rise * 15,
        padZ + Math.cos(yawToFalls) * go * 22,
      ],
      pitch: 0.2 * go,
      yaw: yawToFalls,
      roll: 0.03 * Math.sin(u * 7) * rise,
      rotorRPMScale: 0.06 + spool * 0.94,
      speedRatio: go * 0.8,
    };
  }

  if (t < CUT_FIRE) {
    // In over the lip of the falls, hover, bucket under water, and out again with the load
    const hoverY = poolY + BUCKET_LINE + HELI_HOOK_DROP + BUCKET_HEIGHT + 1.2;
    const dipY = poolY + BUCKET_LINE + HELI_HOOK_DROP + 0.95; // rim just under the surface
    const inU = smoothstep(CUT_FALLS - 1.4, HOVER_AT, t);
    const outU = Math.pow(Math.max(0, (t - DIP_END - 0.35) / (CUT_FIRE - DIP_END - 0.35)), 1.8);
    const dip = smoothstep(DIP_START - 0.3, DIP_START + 0.35, t) * (1 - smoothstep(DIP_END - 0.1, DIP_END + 0.9, t));
    const yawOut = Math.atan2(-70, 120);
    const turn = smoothstep(DIP_START + 0.2, DIP_END + 0.5, t);
    return {
      visible,
      pos: [
        poolX + (1 - inU) * -34 + Math.sin(yawOut) * outU * 32,
        hoverY + (1 - inU) * 22 + (dipY - hoverY) * dip + outU * 11 + Math.sin(t * 2.1) * 0.12,
        poolZ + (1 - inU) * 92 + Math.cos(yawOut) * outU * 32,
      ],
      pitch: -0.1 * Math.sin(inU * Math.PI) + 0.2 * Math.min(1, outU * 1.6),
      yaw: lerpAngleRad(Math.atan2(34, -92), yawOut, turn),
      roll: 0.05 * Math.sin(turn * Math.PI),
      rotorRPMScale: 1.0,
      speedRatio: Math.max(1 - inU, Math.min(1, outU)) * 0.8,
    };
  }

  const sweepYaw = -Math.PI * 0.55;
  const returnYaw = Math.atan2(padX - 11.5, padZ - 71.0);
  const fireAlt = (x: number, z: number) => sampleTerrainHeight(x, z) + 37.5;
  if (t < 167.0) {
    // Straight in from the falls, then a slow sweep along the fire front while the valve is open
    const inU = smoothstep(CUT_FIRE - 1.6, 162.3, t);
    const u = Math.max(0, (t - 161.5) / 5.5);
    const hx = FIRE_HOVER.x - u * 3.0 + (1 - inU) * 34;
    const hz = FIRE_HOVER.z - u * 4.0 - (1 - inU) * 62;
    const turnOut = smoothstep(165.8, 167.0, t);
    return {
      visible,
      pos: [hx, fireAlt(FIRE_HOVER.x - u * 3, FIRE_HOVER.z - u * 4) + (1 - inU) * 9 + Math.sin(t * 2.2) * 0.35, hz],
      pitch: lerpNum(-0.09 * (1 - inU), 0.09, turnOut),
      yaw: lerpAngleRad(
        lerpAngleRad(Math.atan2(-34, 62), sweepYaw - u * 0.22, smoothstep(161.4, 162.8, t)),
        returnYaw,
        turnOut
      ),
      roll: lerpNum(0.03, -0.06, turnOut),
      rotorRPMScale: 1.0,
      speedRatio: Math.max(0.18, 1 - inU) + turnOut * 0.45,
    };
  }

  // Home with an empty bucket
  const u = Math.min(1, (t - 167.0) / 15.0);
  const k = Math.min(1, u * 1.12);
  return {
    visible,
    pos: [
      lerpNum(11.5, padX, k),
      lerpNum(fireAlt(11.5, 71.0), HELI_PAD_ORIGIN_Y + 26.0, u) + Math.sin(u * Math.PI) * 16.0,
      lerpNum(71.0, padZ, k),
    ],
    pitch: 0.11 * (1 - u * 0.5),
    yaw: returnYaw,
    roll: -0.11 * Math.sin(u * Math.PI),
    rotorRPMScale: 1.0,
    speedRatio: 0.85,
  };
}

export interface BucketPose {
  /** Shackle at the top of the bucket. */
  pos: [number, number, number];
  hook: [number, number, number];
  /** Metres of line between hook and shackle; negative while it is still inside the cabin. */
  line: number;
  /** 0 = the folded bag in the cabin, 1 = hanging open. */
  open: number;
}

/** The bucket travels folded in the cabin, goes down on the winch above the falls and comes back up on the way home. */
export function evaluateBucketPose(tSec: number): BucketPose | null {
  const out = smoothstep(WINCH_DOWN, WINCH_DOWN + 1.6, tSec) * (1 - smoothstep(169.5, 174.5, tSec));
  if (out <= 0) return null;
  const h = evaluateHelicopterPose(tSec);
  const hook: [number, number, number] = [h.pos[0], h.pos[1] - HELI_HOOK_DROP, h.pos[2]];
  const line = -HELI_HOOK_DROP + (BUCKET_LINE + HELI_HOOK_DROP) * out;
  const open = smoothstep(0.1, 2.6, line);
  if (line <= 0.05) return { pos: [hook[0], hook[1] - line, hook[2]], hook, line, open };
  // Swing: the load follows where the helicopter was a moment ago (never across a cut)
  const shotStart = tSec >= CUT_FIRE ? CUT_FIRE : CUT_FALLS;
  const past = evaluateHelicopterPose(Math.max(shotStart, tSec - 0.45));
  const free = line / BUCKET_LINE;
  let dx = (past.pos[0] - h.pos[0]) * 0.45 * free;
  let dz = (past.pos[2] - h.pos[2]) * 0.45 * free;
  const d = Math.hypot(dx, dz);
  const max = line * 0.45;
  if (d > 1e-4) {
    const soft = (max * Math.tanh(d / max)) / d;
    dx *= soft;
    dz *= soft;
  }
  return {
    pos: [hook[0] + dx, hook[1] - Math.sqrt(line ** 2 - dx * dx - dz * dz), hook[2] + dz],
    hook,
    line,
    open,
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

/** Offset from the middle of the rescue base, height above its terrace. */
function stationRel(x: number, y: number, z: number): [number, number, number] {
  return [STATION_POS[0] + x, STATION_BASE_Y + y, STATION_POS[1] + z];
}

/** Offset from the pool above the falls where the bucket is filled. */
function fallsRel(x: number, y: number, z: number): [number, number, number] {
  return [FALLS_HEAD_POOL[0] + x, FALLS_HEAD_POOL[1] + y, FALLS_HEAD_POOL[2] + z];
}

/** Offset from the river's centreline, height above the water. */
function riverRel(x: number, y: number, z: number): [number, number, number] {
  return [riverCenterX(z) + x, riverWaterY(z) + y, z];
}

const EMBER_MID: [number, number] = [
  (CAMPFIRE_POS[0] + EMBER_LANDING_POS[0]) / 2,
  (CAMPFIRE_POS[2] + EMBER_LANDING_POS[2]) / 2,
];

/** Where the last sequence hands the camera back: low over the burnt bank, at the first shoots. */
export const SPROUT_SPOT: [number, number] = [10.2, 88.3];
export const RENEWAL_SHOT: Pick<CameraKeyframe, 'pos' | 'target' | 'fov'> = {
  pos: posRel(10.75, 0.34, 89.7),
  target: posRel(10.3, 0.17, 87.9),
  fov: 34,
};

// Shots are cut on story beats; `fov` is the lens (48 = normal, small = long lens)
export const CINEMATIC_CAMERA_KEYFRAMES: CameraKeyframe[] = [
  // ACT 1 (0–22s): the great waterfall -> skimming up the river -> deer drink -> the glade
  { time: 0.0, pos: [262, 92, -610], target: [372, 112, -1120], fov: 50 },
  { time: 8.6, pos: [306, 88, -735], target: [377, 104, -1120], fov: 42 },
  { time: 8.6, pos: riverRel(0.2, 1.5, 162), target: riverRel(0.8, 3.0, 112), fov: 56, cut: true },
  { time: 12.8, pos: riverRel(0.5, 1.05, 128), target: riverRel(0.4, 5.4, 76), fov: 52 },
  { time: 12.8, pos: riverRel(-1.6, 1.3, 109.5), target: posRel(25.2, 1.05, 100.4), fov: 27, cut: true },
  { time: 17.4, pos: riverRel(-2.2, 1.45, 107.6), target: posRel(25.3, 1.1, 99.6), fov: 25 },
  { time: 17.4, pos: posRel(16.5, 5.2, 124.0), target: [27.0, 8.2, 62.0], fov: 46, cut: true },
  { time: 22.4, pos: posRel(12.6, 2.9, 112.0), target: [24.0, 8.6, 62.0], fov: 44 },

  // ACT 2 (22–60s): SUV arrives -> everybody gets out, trunk is unloaded -> tent -> picnic
  { time: 22.4, pos: posRel(-11.6, 1.3, 126.0), target: posRel(-23.0, 1.4, 146.0), fov: 30, cut: true },
  { time: 27.0, pos: posRel(-8.4, 1.7, 119.0), target: posRel(-15.5, 1.3, 122.0), fov: 42 },
  { time: 31.4, pos: posRel(-4.6, 1.9, 110.4), target: posRel(-8.9, 1.15, 104.4), fov: 44 },
  { time: 36.4, pos: posRel(-5.6, 2.05, 110.9), target: posRel(-8.95, 1.05, 104.6), fov: 44 },
  { time: 43.6, pos: posRel(-6.9, 2.0, 111.2), target: posRel(-8.6, 0.95, 105.6), fov: 42 },
  { time: 43.6, pos: posRel(5.6, 2.3, 103.9), target: posRel(2.3, 0.6, 98.4), fov: 48, cut: true },
  { time: 50.4, pos: posRel(3.2, 1.9, 104.3), target: posRel(2.0, 0.7, 98.4), fov: 44 },
  { time: 50.4, pos: posRel(11.2, 2.7, 109.6), target: [13.8, 7.6, 86.0], fov: 46, cut: true },
  { time: 55.0, pos: posRel(10.6, 2.3, 106.4), target: posRel(8.2, 1.1, 96.0), fov: 44 },
  { time: 55.0, pos: posRel(8.2, 1.25, 101.6), target: posRel(4.0, 0.85, 97.0), fov: 36, cut: true },
  { time: 60.0, pos: posRel(7.0, 1.45, 102.2), target: posRel(3.8, 0.85, 97.1), fov: 34 },

  // ACT 3 (60–92s): packing by hand -> loading the car -> SUV drives off -> forgotten embers
  { time: 60.0, pos: posRel(7.5, 1.5, 98.6), target: posRel(4.1, 0.5, 97.2), fov: 44, cut: true },
  { time: 64.2, pos: posRel(6.7, 1.3, 98.9), target: posRel(4.1, 0.42, 97.2), fov: 42 },
  { time: 64.2, pos: posRel(6.4, 2.0, 103.4), target: posRel(2.6, 0.75, 98.2), fov: 42, cut: true },
  { time: 68.6, pos: posRel(4.6, 1.8, 104.2), target: posRel(2.6, 0.75, 98.2), fov: 40 },
  { time: 68.6, pos: posRel(-6.3, 2.0, 111.0), target: posRel(-8.9, 1.0, 105.2), fov: 42, cut: true },
  { time: 76.0, pos: posRel(-4.4, 2.4, 111.6), target: posRel(-8.8, 1.1, 104.2), fov: 42 },
  { time: 78.2, pos: posRel(2.2, 3.4, 118.5), target: posRel(-7.4, 1.3, 108.5), fov: 40 },
  { time: 80.5, pos: posRel(-1.0, 3.4, 121.0), target: posRel(-9.2, 1.35, 112.5), fov: 40 },
  { time: 82.5, pos: posRel(-3.5, 3.4, 116.5), target: posRel(-14.5, 1.35, 120.0), fov: 40 },
  { time: 85.6, pos: posRel(-5.5, 3.6, 120.0), target: posRel(-22.5, 1.3, 144.0), fov: 36 },
  // The fireplace they left behind, the car disappearing beyond it
  { time: 85.6, pos: posRel(11.6, 1.05, 91.6), target: posRel(4.4, 0.85, 99.6), fov: 46, cut: true },
  { time: 90.8, pos: posRel(10.6, 0.95, 92.7), target: posRel(5.4, 0.7, 98.2), fov: 40 },
  { time: 90.8, pos: posRel(9.6, 0.95, 97.4), target: posRel(7.6, 0.3, 95.6), fov: 30, cut: true },

  // ACT 4 (92–114s): the embers breathe -> one flies off -> smoke in the grass -> flames
  { time: 96.2, pos: posRel(9.2, 0.75, 97.0), target: posRel(7.6, 0.32, 95.6), fov: 26 },
  { time: 96.2, pos: posRel(EMBER_MID[0] + 4.4, 1.15, 96.4), target: posRel(CAMPFIRE_POS[0], 1.0, CAMPFIRE_POS[2]), fov: 34, cut: true },
  { time: 100.0, pos: posRel(EMBER_MID[0] + 3.6, 0.9, 91.9), target: posRel(EMBER_LANDING_POS[0], 0.4, EMBER_LANDING_POS[2]), fov: 28 },
  { time: 100.0, pos: posRel(9.7, 0.62, 90.75), target: posRel(8.45, 0.3, 89.15), fov: 30, cut: true },
  { time: 104.4, pos: posRel(10.5, 0.66, 91.5), target: posRel(8.45, 0.42, 89.1), fov: 36 },
  { time: 104.4, pos: posRel(13.4, 1.05, 95.6), target: posRel(8.6, 1.15, 88.6), fov: 46, cut: true },
  { time: 109.0, pos: posRel(13.9, 1.5, 95.9), target: posRel(8.9, 1.4, 87.6), fov: 46 },
  { time: 114.0, pos: posRel(15.2, 4.2, 95.5), target: posRel(10.5, 1.8, 84.0), fov: 48 },

  // ACT 5 (114–144s): Escaping wildfire uphill -> dramatic smoke column -> wide mountain firefront aerial
  { time: 122.6, pos: posRel(5.2, 6.2, 97.0), target: posRel(2.2, 4.4, 75.0), fov: 48 },
  // Under the burning broadleaf: limbs bend, crack and crash down in front of the lens
  { time: 122.6, pos: posRel(1.6, 1.7, 88.2), target: posRel(-0.5, 4.5, 78.2), fov: 48, cut: true },
  { time: 131.4, pos: posRel(1.0, 1.6, 87.4), target: posRel(-0.4, 3.2, 78.4), fov: 48 },
  // Low over the river: the burning bank and its light on the water
  { time: 131.4, pos: riverRel(1.4, 1.9, 107.0), target: posRel(6.0, 6.2, 74.0), fov: 50, cut: true },
  { time: 136.2, pos: riverRel(0.6, 2.6, 94.0), target: posRel(4.5, 7.4, 70.0), fov: 54 },
  // From afar: the whole valley is burning, smoke columns fill the sky
  { time: 136.2, pos: [262, 80, 140], target: [-22, 92, 42], fov: 50, cut: true },
  { time: 146.8, pos: [196, 66, 120], target: [-30, 92, 40], fov: 41 },

  // ACT 6 (144–176s): engines arrive -> rescue base lift-off -> bucket filled above the falls
  //                    -> water over the fire -> ground crew on the hoses
  { time: 146.8, pos: posRel(-8.2, 1.15, 112.5), target: posRel(-18.2, 2.3, 131.0), fov: 40, cut: true },
  { time: CUT_STATION, pos: posRel(-5.2, 1.7, 110.6), target: posRel(-12.6, 1.9, 103.0), fov: 50 },
  // the lookout who saw the smoke, then the base as the helicopter takes off
  { time: CUT_STATION, pos: stationRel(-14.5, 38.2, 18.5), target: stationRel(-23, 33, -2), cut: true },
  { time: CUT_BASE, pos: stationRel(-17.5, 37.6, 17.5), target: stationRel(-23, 32.8, -2.5) },
  { time: CUT_BASE, pos: stationRel(30, 20, 62), target: stationRel(-3, 13, -2), cut: true },
  { time: CUT_FALLS, pos: stationRel(19, 18, 55), target: stationRel(-1, 14.5, -2) },
  { time: CUT_FALLS, pos: fallsRel(120, 26, 235), target: fallsRel(-6, -4, 40), cut: true },
  { time: CUT_HEADPOOL, pos: fallsRel(104, 25, 214), target: fallsRel(-4, 0, 40) },
  { time: CUT_HEADPOOL, pos: fallsRel(30, 7.5, -20), target: fallsRel(0, 4, 0), fov: 32, cut: true },
  { time: CUT_FIRE, pos: fallsRel(21, 9.5, -27), target: fallsRel(0, 6, 0), fov: 36 },
  { time: CUT_FIRE, pos: posRel(22.5, 39.5, 102.0), target: posRel(13.2, 27.5, 73.5), cut: true },
  { time: CUT_CREW, pos: posRel(21.0, 41.0, 101.0), target: posRel(12.2, 25.0, 72.5) },
  { time: CUT_CREW, pos: posRel(0.4, 3.5, 105.2), target: posRel(0.6, 1.9, 84.0), cut: true },
  { time: CUT_JET, pos: posRel(0.0, 3.2, 103.6), target: posRel(0.6, 1.8, 82.0) },
  // Over a firefighter's shoulder, along the jet
  { time: CUT_JET, pos: posRel(-6.0, 1.95, 99.4), target: posRel(0.6, 1.9, 82.0), fov: 40, cut: true },
  { time: CUT_FACES, pos: posRel(-5.2, 1.8, 98.6), target: posRel(0.4, 1.7, 82.0), fov: 37 },

  // ACT 7 (176–190s): the crew looks at the burnt ground -> slow aerial reveal (scar vs living forest)
  { time: CUT_FACES, pos: posRel(2.4, 1.45, 87.4), target: posRel(-2.0, 1.35, 94.0), fov: 38, cut: true },
  { time: CUT_REVEAL, pos: posRel(1.5, 1.5, 88.2), target: posRel(-2.2, 1.35, 94.0), fov: 35 },
  // One unbroken take: from the first green shoot in the ash, up over the river,
  // until the burnt patch, the living forest and the waterfall share the frame
  { time: CUT_REVEAL, ...RENEWAL_SHOT, cut: true, rest: true },
  { time: 183.4, pos: riverRel(-0.6, 6.5, 97.0), target: riverRel(0.6, 6.4, 50.0), fov: 46 },
  { time: 188.6, pos: riverRel(-3.0, 27.0, 121.0), target: posRel(13.0, 13.0, 50.0), fov: 48 },

  // ACT 8 (190–200s): Slow serene pull to platform hero angle beneath fade to black & final message
  { time: 195.0, pos: riverRel(-12.0, 44.0, 146.0), target: posRel(13.0, 14.0, 40.0) },
  {
    time: 200.0,
    pos: [...DEFAULT_CAMERA_POSITION],
    target: [...DEFAULT_CAMERA_TARGET],
  },
];

export const NORMAL_FOV = 48;

const scratchPosA = new Vector3();
const scratchPosB = new Vector3();
const scratchTgtA = new Vector3();
const scratchTgtB = new Vector3();

export function evaluateCinematicCamera(tSec: number): {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
} {
  const t = Math.max(0, Math.min(200.0, tSec));
  const frames = CINEMATIC_CAMERA_KEYFRAMES;

  let i = 0;
  while (i < frames.length - 2 && t >= frames[i + 1].time) {
    i++;
  }

  const f1 = frames[i];
  const f2 = frames[Math.min(frames.length - 1, i + 1)];
  // Neighbours across a cut belong to another shot and must not bend this one
  const f0 = f1.cut ? f1 : frames[Math.max(0, i - 1)];
  const next = frames[Math.min(frames.length - 1, i + 2)];
  const f3 = next.cut ? f2 : next;

  const span = Math.max(0.001, f2.time - f1.time);
  const rawU = Math.max(0, Math.min(1, (t - f1.time) / span));
  // Moving when the shot starts and still moving when it ends; nothing parks at a cut
  const inSlope = f1.rest ? 0 : f1.cut || i === 0 ? 0.9 : 0.45;
  const outSlope = next.cut ? 0.9 : f2 === next ? 0 : 0.45;
  const r2 = rawU * rawU;
  const r3 = r2 * rawU;
  const u = (r3 - 2 * r2 + rawU) * inSlope + (3 * r2 - 2 * r3) + (r3 - r2) * outSlope;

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
    fov: mixNum(f1.fov ?? NORMAL_FOV, f2.fov ?? NORMAL_FOV, u),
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
  const suvVisible = t >= 22.4 && t <= 90.0;
  const carArrivalT = smoothstep(22.6, 32.0, t);
  const carDepartureT = smoothstep(76.2, 90.0, t);

  const openArrive = smoothstep(32.3, 33.1, t) * (1 - smoothstep(35.2, 36.4, t));
  const openPack = smoothstep(70.1, 70.8, t) * (1 - smoothstep(75.0, 75.9, t));
  const suvDoorsOpenT = Math.max(openArrive, openPack);
  const suvTailgateOpenT = Math.max(
    smoothstep(37.9, 38.8, t) * (1 - smoothstep(41.2, 42.5, t)),
    smoothstep(68.7, 69.8, t) * (1 - smoothstep(72.3, 73.6, t))
  );

  const setupStageT = smoothstep(38.5, 48.5, t);
  const bbqActiveT = smoothstep(49.6, 50.4, t) * (1 - smoothstep(59.4, 60.0, t));

  const familyVisible = t >= 32.9 && t <= 75.6;
  const familyAlpha =
    smoothstep(32.9, 33.6, t) * (1 - smoothstep(74.6, 75.6, t));

  const cleanupStageT = smoothstep(60.0, 71.5, t);
  const familyDepartureT = smoothstep(64.6, 74.2, t);

  const windIntensity =
    mixNum(0.18, 0.94, smoothstep(92.0, 108.0, t)) *
    mixNum(1.0, 0.45, smoothstep(172.0, 192.0, t));

  // Coals ignite right as Father lights the grill before the picnic shot (t = 50.4s) & stay smoldering!
  const campfireLevel =
    smoothstep(49.0, 50.4, t) *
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
  const stationDispatchActive = t >= 148.0 && t <= 165.0;
  const heliActive = t >= 144.0 && t <= 183.0;
  const heliFlightT = Math.max(0, Math.min(1, (t - LIFTOFF) / 29.3));
  const waterDropT = t >= 162.0 && t <= 165.6 ? (t - 162.0) / 3.6 : 0;
  const bucketFillLevel =
    t < 162.0 ? smoothstep(DIP_START + 0.2, DIP_START + 1.1, t) : t < 165.6 ? Math.max(0, 1.0 - (t - 162.0) / 3.6) : 0.0;
  const dumpValveOpen =
    t >= 162.0 && t <= 165.8 ? Math.sin(((t - 162.0) / 3.8) * Math.PI) : 0.0;
  const heliWaterState: HeliWaterState =
    t < LIFTOFF
      ? 'staged'
      : t < CUT_FIRE
      ? 'filling'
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

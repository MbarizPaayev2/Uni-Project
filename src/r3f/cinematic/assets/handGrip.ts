// ============================================================
// Hands that hold things. The arm brings the wrist to where the palm meets the
// object, the hand turns to face it, and the fingers close around it, so the
// object lies against the skin instead of inside it.
// ============================================================

import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { reachWithHands, rotateBoneWorld, type HumanRig } from './humanModels';

export type Side = 'R' | 'L';

export interface HandHold {
  /** World point on the object that the middle of the palm touches. */
  palm: Vector3;
  /** Where the fingers point and which way the palm looks (made perpendicular here). */
  fingers: Vector3;
  facing: Vector3;
  /** Bend of the three joints (radians), index to little finger. */
  curl: ReadonlyArray<readonly [number, number, number]>;
  /** World point the tip of the thumb goes for. */
  thumb?: Vector3;
}

const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
/** Skin and muscle between the bones of the palm and its surface. */
const PALM_DEPTH = 0.017;
/** Middle of the palm, as a share of the way from wrist to knuckle. */
const PALM_AT = 0.78;

const p0 = new Vector3();
const p1 = new Vector3();
const p2 = new Vector3();
const d = new Vector3();
const n = new Vector3();
const s = new Vector3();
const axis = new Vector3();
const wrist = { R: new Vector3(), L: new Vector3() };
const basis = new Matrix4();
const qNow = new Quaternion();
const qWant = new Quaternion();
const turn = new Quaternion();
const half = new Quaternion();

function joint(rig: HumanRig, side: Side, name: string, no: 1 | 2 | 3): Object3D | undefined {
  return rig.bones[`${name}_0${no}_${side === 'R' ? 'r' : 'l'}`]?.bone;
}

/** Fingers, palm normal and their cross product as the hand stands now. */
function readHand(rig: HumanRig, side: Side): boolean {
  const hand = rig.bones[`Hand${side}`]?.bone;
  const index = joint(rig, side, 'index', 1);
  const middle = joint(rig, side, 'middle', 1);
  const pinky = joint(rig, side, 'pinky', 1);
  if (!hand || !index || !middle || !pinky) return false;
  hand.getWorldPosition(p0);
  d.subVectors(middle.getWorldPosition(p1), p0).normalize();
  s.subVectors(pinky.getWorldPosition(p1), index.getWorldPosition(p2));
  n.crossVectors(d, s).normalize();
  if (side === 'L') n.negate();
  return true;
}

const toQuat = (out: Quaternion) => out.setFromRotationMatrix(basis.makeBasis(d, n, s.crossVectors(d, n)));

function faceHand(rig: HumanRig, side: Side, hold: HandHold): void {
  const want = () => {
    d.copy(hold.fingers).normalize();
    n.copy(hold.facing).addScaledVector(d, -hold.facing.dot(d)).normalize();
    toQuat(qWant);
  };
  if (!readHand(rig, side)) return;
  const hand = rig.bones[`Hand${side}`].bone;
  const fore = rig.bones[`LowerArm${side}`].bone;
  toQuat(qNow);
  want();
  turn.copy(qWant).multiply(qNow.invert());
  // A wrist hardly twists: most of that turn happens along the forearm
  axis.subVectors(hand.getWorldPosition(p1), fore.getWorldPosition(p2)).normalize();
  let twist = 2 * Math.atan2(turn.x * axis.x + turn.y * axis.y + turn.z * axis.z, turn.w);
  if (twist > Math.PI) twist -= Math.PI * 2;
  if (twist < -Math.PI) twist += Math.PI * 2;
  rotateBoneWorld(fore, half.setFromAxisAngle(axis, twist * 0.6));
  readHand(rig, side);
  toQuat(qNow);
  want();
  rotateBoneWorld(hand, turn.copy(qWant).multiply(qNow.invert()));
}

function closeFingers(rig: HumanRig, side: Side, hold: HandHold): void {
  if (!readHand(rig, side)) return;
  axis.crossVectors(d, n).normalize();
  FINGERS.forEach((name, i) => {
    const bend = hold.curl[Math.min(i, hold.curl.length - 1)];
    for (const no of [1, 2, 3] as const) {
      const bone = joint(rig, side, name, no);
      if (bone) rotateBoneWorld(bone, turn.setFromAxisAngle(axis, bend[no - 1]));
    }
  });
  if (!hold.thumb) return;
  for (const [no, most] of [[1, 0.75], [2, 0.6]] as const) {
    const bone = joint(rig, side, 'thumb', no);
    const tip = joint(rig, side, 'thumb', 3);
    if (!bone || !tip) return;
    bone.getWorldPosition(p0);
    p1.subVectors(tip.getWorldPosition(p1), p0).normalize();
    p2.subVectors(hold.thumb, p0).normalize();
    turn.setFromUnitVectors(p1, p2);
    const angle = p1.angleTo(p2);
    if (angle > most) turn.slerp(qNow.identity(), 1 - most / angle);
    rotateBoneWorld(bone, turn);
  }
}

/** Brings both hands onto what they hold. Call after the body's own pose. */
export function holdWithHands(rig: HumanRig, right: HandHold | null, left: HandHold | null, maxBend = 1.04): void {
  rig.root.updateWorldMatrix(true, true);
  for (const [side, hold] of [['R', right], ['L', left]] as const) {
    if (!hold) continue;
    const hand = rig.bones[`Hand${side}`]?.bone;
    const middle = joint(rig, side, 'middle', 1);
    if (!hand || !middle) continue;
    const length = hand.getWorldPosition(p0).distanceTo(middle.getWorldPosition(p1));
    d.copy(hold.fingers).normalize();
    n.copy(hold.facing).addScaledVector(d, -hold.facing.dot(d)).normalize();
    wrist[side].copy(hold.palm).addScaledVector(n, -PALM_DEPTH).addScaledVector(d, -length * PALM_AT);
  }
  reachWithHands(rig, right && wrist.R, left && wrist.L, maxBend);
  for (const [side, hold] of [['R', right], ['L', left]] as const) {
    if (!hold) continue;
    faceHand(rig, side, hold);
    closeFingers(rig, side, hold);
  }
}

/** Middle of the palm's surface and the way it looks, once the arm has settled. */
export function palmOf(rig: HumanRig, side: Side, at: Vector3, facing: Vector3): void {
  if (!readHand(rig, side)) return;
  const middle = joint(rig, side, 'middle', 1) as Object3D;
  at.copy(p0).lerp(middle.getWorldPosition(p1), PALM_AT).addScaledVector(n, PALM_DEPTH);
  facing.copy(n);
}

/** Between the thumb and the first finger, where a pen rests. */
export function webOf(rig: HumanRig, side: Side, out: Vector3): void {
  const thumb = joint(rig, side, 'thumb', 2);
  const index = joint(rig, side, 'index', 1);
  if (thumb && index) out.copy(thumb.getWorldPosition(p0)).lerp(index.getWorldPosition(p1), 0.6);
}

export function bowHead(rig: HumanRig, angle: number): void {
  const neck = rig.bones.Neck?.bone;
  if (!neck) return;
  rig.root.getWorldQuaternion(qNow);
  axis.set(1, 0, 0).applyQuaternion(qNow);
  rotateBoneWorld(neck, turn.setFromAxisAngle(axis, angle));
}

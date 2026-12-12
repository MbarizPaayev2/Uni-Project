'use client';

// Heavy burning limbs: bark, dried foliage, flames along the wood and the
// burst of sparks when a limb tears off and when it hits the ground.

import React, { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  TubeGeometry,
  Vector3,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getForestTextures } from '@/r3f/environment/proceduralTextures';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { LIMBS, evaluateLimb, type LimbPose } from './limbMotion';

const FLAMES_PER_LIMB = 7;
const SPARKS_PER_BURST = 34;
const SPARK_LIFE = 1.9;
const MAX_SPARKS = SPARKS_PER_BURST * 6;

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

interface Twig {
  from: Vector3;
  to: Vector3;
  r: number;
}

/** Unit-length limb (thick end at the origin, pointing +X). */
function buildLimbGeometries(): { wood: BufferGeometry; leaves: BufferGeometry } {
  const spine = new CatmullRomCurve3([
    new Vector3(0, 0, 0),
    new Vector3(0.26, 0.012, 0.02),
    new Vector3(0.52, -0.014, -0.022),
    new Vector3(0.78, 0.02, 0.012),
    new Vector3(1, 0.045, 0.03),
  ]);
  const bough = new TubeGeometry(spine, 22, 0.042, 9, false);
  const pos = bough.getAttribute('position') as BufferAttribute;
  const c = new Vector3();
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    const ring = Math.floor(i / 10);
    const u = ring / 22;
    spine.getPointAt(Math.min(1, u), c);
    v.fromBufferAttribute(pos, i).sub(c);
    const taper = 1.12 - u * 0.95;
    const knot = 1 + 0.14 * Math.sin(u * 31 + (i % 10) * 2.1) + 0.1 * Math.sin((i % 10) * 4.2);
    v.multiplyScalar(taper * knot);
    // Splintered break at the thick end
    const splinter = ring === 0 ? -0.07 * hash(i * 3.7) : 0;
    pos.setXYZ(i, c.x + v.x + splinter, c.y + v.y, c.z + v.z);
  }

  const twigs: Twig[] = [];
  for (let i = 0; i < 11; i++) {
    const u = 0.24 + (i / 11) * 0.74;
    const from = spine.getPointAt(u);
    const a = i * 2.4 + hash(i) * 0.8;
    const reach = (0.34 - u * 0.17) * (0.75 + hash(i + 9) * 0.5);
    const to = from.clone().add(
      new Vector3(reach * (0.75 + hash(i + 3) * 0.4), Math.sin(a) * reach * 0.55, Math.cos(a) * reach)
    );
    twigs.push({ from, to, r: 0.013 * (1.25 - u * 0.6) });
  }

  const parts: BufferGeometry[] = [bough];
  const leafParts: BufferGeometry[] = [];
  const up = new Vector3(0, 1, 0);
  const q = new Quaternion();
  const m = new Matrix4();
  twigs.forEach((tw, i) => {
    const d = tw.to.clone().sub(tw.from);
    const len = d.length();
    const g = new CylinderGeometry(tw.r * 0.35, tw.r, len, 5, 1);
    g.translate(0, len / 2, 0);
    m.compose(tw.from, q.setFromUnitVectors(up, d.clone().normalize()), new Vector3(1, 1, 1));
    g.applyMatrix4(m);
    parts.push(g);
    // Dried foliage sprays towards the twig end
    for (let k = 0; k < 2; k++) {
      const s = 0.13 + hash(i * 7 + k) * 0.08;
      const card = new PlaneGeometry(s, s);
      const at = tw.from.clone().lerp(tw.to, 0.68 + k * 0.3);
      m.compose(
        at,
        q.setFromEuler(new Euler(hash(i + k * 5) * 3.1, hash(i * 2 + k) * 6.2, hash(i * 3 + k) * 3.1)),
        new Vector3(1, 1, 1)
      );
      card.applyMatrix4(m);
      leafParts.push(card);
    }
  });

  const wood = mergeGeometries(parts, false) ?? bough;
  const leaves = mergeGeometries(leafParts, false) ?? new PlaneGeometry(0.2, 0.2);
  parts.forEach((p) => p !== wood && p.dispose());
  leafParts.forEach((p) => p !== leaves && p.dispose());

  // Fresh torn wood at the break, charred bark everywhere else
  const wp = wood.getAttribute('position') as BufferAttribute;
  const colors = new Float32Array(wp.count * 3);
  for (let i = 0; i < wp.count; i++) {
    const x = wp.getX(i);
    const torn = Math.max(0, 1 - Math.max(0, x + 0.03) / 0.05);
    const n = 0.75 + hash(i) * 0.5;
    colors[i * 3] = (0.2 + torn * 0.6) * n;
    colors[i * 3 + 1] = (0.165 + torn * 0.36) * n;
    colors[i * 3 + 2] = (0.14 + torn * 0.14) * n;
  }
  wood.setAttribute('color', new BufferAttribute(colors, 3));
  wood.computeVertexNormals();
  return { wood, leaves };
}

interface BurningLimbsProps {
  elapsedRef: MutableRefObject<number>;
  flameTexture: Texture;
  emberTexture: Texture;
}

export const BurningLimbs: React.FC<BurningLimbsProps> = ({ elapsedRef, flameTexture, emberTexture }) => {
  const camera = useThree((s) => s.camera);
  const woodRef = useRef<InstancedMesh | null>(null);
  const leafRef = useRef<InstancedMesh | null>(null);
  const flameRef = useRef<InstancedMesh | null>(null);
  const sparkRef = useRef<InstancedMesh | null>(null);

  const { wood, leaves } = useMemo(() => buildLimbGeometries(), []);
  const quad = useMemo(() => new PlaneGeometry(1, 1), []);
  const woodMat = useMemo(
    () => new MeshStandardMaterial({
        vertexColors: true, map: getForestTextures().barkMap, color: '#8f857c', roughness: 1, emissive: '#ff4a10', emissiveIntensity: 0,
      }),
    []
  );
  const leafMat = useMemo(
    () =>
      new MeshStandardMaterial({
        map: getForestTextures().foliageMap,
        color: '#8a6a3a',
        alphaTest: 0.4,
        side: DoubleSide,
        roughness: 0.9,
      }),
    []
  );
  const flameMat = useMemo(
    () =>
      new MeshBasicMaterial({
        map: flameTexture, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
      }),
    [flameTexture]
  );
  const sparkMat = useMemo(
    () =>
      new MeshBasicMaterial({
        map: emberTexture, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
      }),
    [emberTexture]
  );
  useEffect(
    () => () => {
      [wood, leaves, quad].forEach((g) => g.dispose());
      [woodMat, leafMat, flameMat, sparkMat].forEach((mt) => mt.dispose());
    },
    [wood, leaves, quad, woodMat, leafMat, flameMat, sparkMat]
  );

  const s = useMemo(
    () => ({
      p: new Vector3(), q: new Quaternion(), yaw: new Quaternion(), pitch: new Quaternion(), roll: new Quaternion(),
      scale: new Vector3(), m: new Matrix4(), up: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1), x: new Vector3(1, 0, 0),
      board: new Quaternion(), color: new Color(),
    }),
    []
  );

  useFrame(() => {
    const w = woodRef.current;
    const lf = leafRef.current;
    const fl = flameRef.current;
    const sp = sparkRef.current;
    if (!w || !lf || !fl || !sp) return;
    const t = elapsedRef.current;
    let flames = 0;
    let sparks = 0;

    const orient = (pose: LimbPose) => {
      s.yaw.setFromAxisAngle(s.up, pose.yaw);
      s.pitch.setFromAxisAngle(s.z, pose.pitch);
      s.roll.setFromAxisAngle(s.x, pose.roll);
      s.q.copy(s.yaw).multiply(s.pitch).multiply(s.roll);
    };

    const burst = (x: number, y: number, z: number, t0: number, key: number, power: number) => {
      const age = t - t0;
      if (age < 0 || age > SPARK_LIFE) return;
      for (let i = 0; i < SPARKS_PER_BURST && sparks < MAX_SPARKS; i++) {
        const life = SPARK_LIFE * (0.45 + hash(key + i * 1.3) * 0.55);
        if (age > life) continue;
        const a = hash(key + i * 2.7) * Math.PI * 2;
        const sp0 = (0.8 + hash(key + i * 3.9) * 2.6) * power;
        const drag = (1 - Math.exp(-age * 2.1)) / 2.1;
        const vy = (1.2 + hash(key + i * 5.1) * 3.4) * power;
        s.p.set(
          x + Math.cos(a) * sp0 * drag,
          Math.max(y - 0.05, y + vy * drag - 0.9 * age * age + Math.sin(age * 5 + i) * 0.06),
          z + Math.sin(a) * sp0 * drag
        );
        const size = (0.05 + hash(key + i * 7.7) * 0.09) * (1 - age / life);
        s.scale.setScalar(size);
        s.m.compose(s.p, camera.quaternion, s.scale);
        sp.setMatrixAt(sparks++, s.m);
      }
    };

    s.board.setFromAxisAngle(s.up, Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]));

    for (let i = 0; i < LIMBS.length; i++) {
      const b = LIMBS[i];
      const pose = evaluateLimb(b, t);
      orient(pose);
      s.p.set(pose.x, pose.y, pose.z);
      s.scale.setScalar(b.length);
      s.m.compose(s.p, s.q, s.scale);
      w.setMatrixAt(i, s.m);
      lf.setMatrixAt(i, s.m);
      // Foliage dries, then burns black
      const heat = Math.min(1, Math.max(0, (t - b.tIgnite + 6) / 16));
      s.color.setRGB(0.95 - heat * 0.72, 1.0 - heat * 0.82, 0.75 - heat * 0.66);
      lf.setColorAt(i, s.color);

      if (pose.flame > 0.02) {
        for (let k = 0; k < FLAMES_PER_LIMB; k++) {
          const u = 0.12 + (k / (FLAMES_PER_LIMB - 1)) * 0.82;
          const flick = 0.72 + 0.28 * Math.sin(t * (9 + k * 1.7) + k * 2.3 + b.seed * 9);
          const size = pose.flame * flick * (0.95 + hash(i * 9 + k) * 0.8) * (b.length / 4);
          if (size < 0.05) continue;
          s.p.set(u * b.length, 0, 0).applyQuaternion(s.q);
          s.p.x += pose.x;
          s.p.y += pose.y + size * 0.42;
          s.p.z += pose.z;
          s.scale.set(size * 0.8, size * 1.45, 1);
          s.m.compose(s.p, s.board, s.scale);
          fl.setMatrixAt(flames++, s.m);
        }
      }

      burst(b.x, b.y, b.z, b.tCrack, i * 41 + 3, 0.85);
      burst(b.tipX, b.tipY + 0.15, b.tipZ, b.tHit, i * 41 + 17, 1.1);
      const mid = evaluateLimb(b, b.tRest);
      burst(
        (mid.x + b.tipX) / 2, sampleTerrainHeight((mid.x + b.tipX) / 2, (mid.z + b.tipZ) / 2) + 0.15,
        (mid.z + b.tipZ) / 2, b.tRest, i * 41 + 29, 1.25
      );
    }
    woodMat.emissiveIntensity = 0.012 * Math.min(1, Math.max(0, (t - 112) / 8)) * (0.8 + 0.2 * Math.sin(t * 6.1));
    w.instanceMatrix.needsUpdate = true;
    lf.instanceMatrix.needsUpdate = true;
    if (lf.instanceColor) lf.instanceColor.needsUpdate = true;
    fl.count = flames;
    fl.visible = flames > 0;
    if (flames > 0) fl.instanceMatrix.needsUpdate = true;
    sp.count = sparks;
    sp.visible = sparks > 0;
    if (sparks > 0) sp.instanceMatrix.needsUpdate = true;
  });

  return (
    <group name="burning-limbs">
      <instancedMesh ref={woodRef} args={[wood, woodMat, LIMBS.length]} frustumCulled={false} castShadow />
      <instancedMesh ref={leafRef} args={[leaves, leafMat, LIMBS.length]} frustumCulled={false} />
      <instancedMesh ref={flameRef} args={[quad, flameMat, LIMBS.length * FLAMES_PER_LIMB]} frustumCulled={false} renderOrder={3} />
      <instancedMesh ref={sparkRef} args={[quad, sparkMat, MAX_SPARKS]} frustumCulled={false} renderOrder={4} />
    </group>
  );
};

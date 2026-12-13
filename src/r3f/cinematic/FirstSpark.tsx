'use client';

// ============================================================
// The moment everything turns on: the flown ember lies in the dry grass,
// breathes, eats its way along the blades and draws a thread of smoke, until
// the first flame stands up. Seen from two metres away (story 100–106 s).
// ============================================================

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, CanvasTexture, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { PuffField } from './puffs';
import { EMBER_LANDING_POS } from './timeline';

const SPARKS = 34;
const WISPS = 46;

const fract = (x: number) => x - Math.floor(x);
const rnd = (i: number, k: number) => fract(Math.sin(i * 127.1 + k * 311.7) * 43758.5453);
const step = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

function coalTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,226,150,1)');
  r.addColorStop(0.14, 'rgba(255,140,40,0.95)');
  r.addColorStop(0.4, 'rgba(230,52,8,0.32)');
  r.addColorStop(1, 'rgba(150,20,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

export const FirstSpark: React.FC<{ elapsedRef: React.MutableRefObject<number> }> = ({ elapsedRef }) => {
  const groupRef = useRef<Group>(null);
  const sparksRef = useRef<InstancedMesh>(null);
  const kit = useMemo(() => {
    const map = coalTexture();
    return {
      map,
      quad: new PlaneGeometry(1, 1),
      coal: new MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false }),
      smoke: new PuffField(WISPS, {
        sun: [1.15, 1.02, 0.86],
        sky: [0.5, 0.52, 0.56],
        ground: [0.42, 0.22, 0.12],
        relief: 0.8,
        detail: 1.1,
        edge: 0.9,
        nearFade: 0.6,
        scale: 1.4,
      }),
      m: new Matrix4(),
      p: new Vector3(),
      s: new Vector3(),
    };
  }, []);

  useEffect(
    () => () => {
      kit.map.dispose();
      kit.quad.dispose();
      kit.coal.dispose();
      kit.smoke.dispose();
    },
    [kit]
  );

  useFrame(({ camera }) => {
    const t = elapsedRef.current;
    const group = groupRef.current;
    const sparks = sparksRef.current;
    if (!group || !sparks) return;
    group.visible = t > 99.6 && t < 112;
    if (!group.visible) return;

    const [ex, , ez] = EMBER_LANDING_POS;
    const { m, p, s, smoke } = kit;
    const alive = 1 - step(106.5, 109.5, t);
    const creep = step(100.4, 105, t);

    // The coal itself, then the glow crawling along the blades around it
    let n = 0;
    for (let i = 0; i < SPARKS; i++) {
      const r = i === 0 ? 0 : Math.sqrt(rnd(i, 1)) * 0.52;
      const reach = creep * 0.62;
      const lit = i === 0 ? step(99.8, 100.1, t) : step(r * 0.9, r * 0.9 + 0.08, reach) * (1 - step(0.2, 0.5, reach - r * 0.9) * 0.6);
      if (lit * alive < 0.02) continue;
      const a = rnd(i, 2) * 6.283;
      const x = ex + Math.cos(a) * r + (i === 0 ? 0 : creep * 0.05);
      const z = ez + Math.sin(a) * r;
      const breathe = 0.72 + 0.28 * Math.sin(t * (i === 0 ? 4.2 : 6 + rnd(i, 3) * 7) + i);
      const size = (i === 0 ? 0.3 + creep * 0.16 : 0.05 + rnd(i, 4) * 0.09) * breathe * lit * alive;
      p.set(x, sampleTerrainHeight(x, z) + 0.13 + (i === 0 ? 0.03 : rnd(i, 5) * 0.16), z);
      s.set(size, size, 1);
      sparks.setMatrixAt(n++, m.compose(p, camera.quaternion, s));
    }
    // bits that the wind lifts off
    for (let i = 0; i < 10 && n < SPARKS + 10; i++) {
      const k = fract(t * (0.5 + rnd(i, 8) * 0.4) + rnd(i, 9));
      const size = 0.035 * (1 - k) * step(101, 103, t) * alive;
      if (size < 0.004) continue;
      const x = ex + (rnd(i, 10) - 0.5) * 0.4 + k * 0.7 + Math.sin(k * 9 + i) * 0.07;
      const z = ez + (rnd(i, 11) - 0.5) * 0.4 - k * 0.45;
      p.set(x, sampleTerrainHeight(ex, ez) + 0.15 + k * 1.25, z);
      s.set(size, size, 1);
      sparks.setMatrixAt(n++, m.compose(p, camera.quaternion, s));
    }
    sparks.count = n;
    sparks.instanceMatrix.needsUpdate = true;

    // A thread of smoke that thickens and leans with the wind
    const strength = step(100.1, 101.8, t) * (1 - step(107, 110, t));
    const rise = 0.5 + creep * 0.35;
    const y0 = sampleTerrainHeight(ex, ez) + 0.16;
    smoke.begin();
    for (let i = 0; i < WISPS; i++) {
      const k = fract(t * 0.36 * rise + i / WISPS);
      const bend = k * k;
      const curl = Math.sin(k * 7.5 - t * 1.6 + i * 0.4) * 0.12 * k;
      const r = (0.045 + k * (0.2 + creep * 0.36)) * (0.8 + rnd(i, 6) * 0.5);
      smoke.add(
        ex + bend * (0.5 + creep * 0.7) + curl, y0 + k * (1.5 + creep * 0.7), ez - bend * 0.4 + curl * 0.6, r,
        0.82, (1 - step(0, 0.16, k)) * 0.8, 0.46 * strength * step(0, 0.06, k) * (1 - k) ** 1.2, rnd(i, 7), rnd(i, 12) * 6.283
      );
    }
    smoke.commit(camera, t);
  });

  return (
    <group ref={groupRef} visible={false}>
      <instancedMesh ref={sparksRef} args={[kit.quad, kit.coal, SPARKS + 10]} frustumCulled={false} renderOrder={3} />
      <primitive object={kit.smoke.mesh} />
    </group>
  );
};

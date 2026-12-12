'use client';

// ============================================================
// Yellow water bomber and the water it drops (film seconds).
// ============================================================

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Material, Mesh } from 'three';
import { compileObjectAsync } from '@/r3f/environment/asyncShaderCompile';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { worldToGrid } from '@/lib/worldGrid';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import { PLANE_CUT } from './filmClock';
import { PuffField } from './puffs';
import { buildTanker } from './assets/tankerModel';
import { DROP_FROM, DROP_TO, evaluateTankerPose, tankerVisible, waterParcel } from './tankerFlight';

const rnd = (i: number, k: number): number => {
  const n = Math.sin(i * 91.7 + k * 271.9) * 43758.5453;
  return n - Math.floor(n);
};

export const Tanker: React.FC<{ filmRef: React.MutableRefObject<number> }> = ({ filmRef }) => {
  const { camera, gl, scene } = useThree();
  const quality = useSimulationStore((s) => s.qualityPreset);
  const parcels = quality === 'high' ? 780 : quality === 'medium' ? 480 : 270;
  const swell = Math.pow(780 / parcels, 0.3);
  const tanker = useMemo(() => buildTanker(), []);
  const splashes = useRef(0);

  const water = useMemo(
    () =>
      new PuffField(parcels, {
        sun: [0.82, 0.78, 0.73],
        sky: [0.46, 0.49, 0.53],
        ground: [0.2, 0.2, 0.21],
        relief: 1.9,
        detail: 1.2,
        edge: 1.25,
        scale: 4.2,
        streak: 1,
        nearFade: 10,
      }),
    [parcels]
  );
  useEffect(() => () => water.dispose(), [water]);
  useEffect(() => {
    tanker.root.visible = false;
    void compileObjectAsync(gl, tanker.root, camera, scene);
    return () => {
      tanker.root.traverse((o) => {
        const m = o as Mesh;
        m.geometry?.dispose();
        (m.material as Material | undefined)?.dispose();
      });
    };
  }, [tanker, gl, camera, scene]);

  useFrame(({ clock }, delta) => {
    const film = filmRef.current;
    const on = tankerVisible(film);
    tanker.root.visible = on;
    water.begin();
    if (on) {
      const s = film - PLANE_CUT;
      const pose = evaluateTankerPose(film);
      tanker.root.position.set(...pose.pos);
      tanker.root.rotation.set(pose.pitch, pose.yaw, pose.roll);
      for (const p of tanker.props) p.rotation.z += delta * 47;

      const e = camera.matrixWorld.elements;
      for (let i = 0; i < parcels; i++) {
        // most of the load leaves at once, the rest trails off
        const q = (i + 0.5) / parcels;
        const rel = DROP_FROM + (DROP_TO - DROP_FROM) * Math.pow(q, 1.12);
        const age = s - rel;
        if (age <= 0 || age > 7) continue;
        // heavy threads run ahead of the mist they leave behind
        const thread = i % 3 === 0;
        const lag = age * (thread ? 1.02 + 0.3 * rnd(i, 1) : 0.5 + 0.5 * rnd(i, 1));
        const [x, y, z] = waterParcel(rel, lag);
        const ang = i * 2.3999;
        const out = Math.sqrt(rnd(i, 2));
        const r = (0.3 + 2.3 * Math.pow(age, 0.85)) * out;
        const px = x + Math.cos(ang) * r;
        const pz = z + Math.sin(ang) * r * 1.15;
        // the mass breaks on the canopy and rolls outwards
        const floor = sampleTerrainHeight(px, pz) + 8 + rnd(i, 3) * 8;
        const landed = Math.min(1, Math.max(0, floor - y) / 14);
        const grown = 1 - Math.exp(-age * 0.8);
        if (thread) {
          if (landed > 0.6) continue;
          // long axis along the fall, as the lens sees it
          const [x2, y2, z2] = waterParcel(rel, lag + 0.06);
          const dx = x2 - x;
          const dy = y2 - y;
          const dz = z2 - z;
          const right = dx * e[0] + dy * e[1] + dz * e[2];
          const up = dx * e[4] + dy * e[5] + dz * e[6];
          water.add(
            px, Math.max(y, floor), pz, swell * (0.55 + 1.9 * grown * (0.6 + 0.6 * rnd(i, 4))), 0.95, 0,
            Math.min(1, age * 9) * Math.max(0, 1 - age / 3.4) * (1 - landed / 0.6) * 0.95, rnd(i, 5),
            Math.atan2(-right, up), 1.3 + 2.4 * Math.min(1, age * 1.6),
            Math.cos(ang) * out, 0, Math.sin(ang) * out
          );
          continue;
        }
        const opacity = Math.min(1, age * 7) * Math.pow(Math.max(0, 1 - Math.max(0, age - 1.3) / 4.2), 1.4);
        water.add(
          px + Math.cos(ang) * landed * 6, Math.max(y, floor) + landed * 2, pz + Math.sin(ang) * landed * 6,
          swell * (0.7 + 3.7 * grown * (0.5 + 0.8 * rnd(i, 4)) + landed * 3.2),
          0.95, 0, opacity * (0.85 - 0.45 * landed), rnd(i, 5), Math.sin(ang) * 0.2, 1.1,
          Math.cos(ang) * out, 0.25, Math.sin(ang) * out
        );
      }

      // The fire under it goes out
      const due = Math.floor((s - DROP_FROM - 1.9) / 0.35);
      if (s > DROP_FROM + 1.9 && due > splashes.current && due <= 6) {
        splashes.current = due;
        const [x, , z] = waterParcel(DROP_FROM + ((DROP_TO - DROP_FROM) * due) / 6, 1.9);
        const g = worldToGrid(x, z);
        useSimulationStore.getState().enqueueWaterSuppress(g.col, g.row, 5, 0.94);
        fireRuntimeState.pushWaterBurst(x, sampleTerrainHeight(x, z), z, 12);
      }
    } else {
      splashes.current = 0;
    }
    water.commit(camera, clock.elapsedTime);
  });

  return (
    <>
      <primitive object={tanker.root} />
      <primitive object={water.mesh} renderOrder={5} />
    </>
  );
};

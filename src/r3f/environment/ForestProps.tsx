'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Euler,
  FrontSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { compileObjectAsync } from './asyncShaderCompile';
import { useForestInitStore } from '@/store/forestInitStore';
import { useSimulationStore } from '@/store/simulationStore';
import { createSeededRng, sampleTerrainHeight } from './terrainMath';
import { MossyRocks, buildRock, buildRockMaterial } from './MossyRocks';
import { MountainRiver } from './MountainRiver';
import { riverCenterX, riverHalfWidth } from './riverMath';
import { getForestLayout, PRESET_FRACTIONS } from './forestDistribution';
import { getPropGeometries } from './propGeometries';
import { getForestTextures } from './proceduralTextures';

function buildCobbleGeometry(): BufferGeometry {
  const base = new DodecahedronGeometry(0.14, 1);
  const geom = base.toNonIndexed();
  base.dispose();

  const pos = geom.getAttribute('position') as BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const wetBase = new Color('#5c5a54');
  const dryTop = new Color('#8c887d');
  const tmp = new Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const mod = 1.0 + Math.sin(x * 13.0 + z * 11.0) * 0.1 + Math.cos(y * 9.0) * 0.06;
    pos.setXYZ(i, x * mod * 1.15, y * mod * 0.54, z * mod * 0.92);

    const t = Math.max(0, Math.min(1, (y + 0.14) / 0.28));
    tmp.copy(wetBase).lerp(dryTop, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geom.setAttribute('color', new BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

function buildReedClumpGeometry(): BufferGeometry {
  const rng = createSeededRng(5207);
  const parts: BufferGeometry[] = [];
  const bladeCount = 9;
  const cRoot = new Color('#293a1c');
  const cMid = new Color('#4d6c2c');
  const cTip = new Color('#7d8b40');
  const tmp = new Color();

  for (let b = 0; b < bladeCount; b++) {
    const yaw = (b / bladeCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const radialOffset = 0.02 + rng() * 0.11;
    const height = 0.52 + rng() * 0.42;
    const baseHalfW = 0.015 + rng() * 0.008;
    const arch = 0.12 + rng() * 0.18;

    const blade = new BufferGeometry();
    const segsY = 3;
    const positions = new Float32Array((segsY * 2 + 1) * 3);
    const colors = new Float32Array((segsY * 2 + 1) * 3);
    const indices: number[] = [];

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    for (let s = 0; s < segsY; s++) {
      const t = s / segsY;
      const w = baseHalfW * (1 - t * 0.72);
      const y = t * height;
      const out = radialOffset + t * t * arch;
      const cx = cosY * out;
      const cz = sinY * out;
      const px = -sinY * w;
      const pz = cosY * w;

      const vIdx = s * 2;
      positions[vIdx * 3] = cx - px;
      positions[vIdx * 3 + 1] = y;
      positions[vIdx * 3 + 2] = cz - pz;

      positions[(vIdx + 1) * 3] = cx + px;
      positions[(vIdx + 1) * 3 + 1] = y;
      positions[(vIdx + 1) * 3 + 2] = cz + pz;

      tmp.copy(cRoot).lerp(cMid, Math.min(1, t * 1.6));
      if (t > 0.5) {
        tmp.lerp(cTip, (t - 0.5) * 2.0);
      }
      for (const k of [vIdx, vIdx + 1]) {
        colors[k * 3] = tmp.r;
        colors[k * 3 + 1] = tmp.g;
        colors[k * 3 + 2] = tmp.b;
      }
    }

    const tipIdx = segsY * 2;
    const tipOut = radialOffset + arch * 1.12;
    positions[tipIdx * 3] = cosY * tipOut;
    positions[tipIdx * 3 + 1] = height;
    positions[tipIdx * 3 + 2] = sinY * tipOut;
    colors[tipIdx * 3] = cTip.r;
    colors[tipIdx * 3 + 1] = cTip.g;
    colors[tipIdx * 3 + 2] = cTip.b;

    for (let s = 0; s < segsY - 1; s++) {
      const a = s * 2;
      const b0 = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b0, c, b0, d, c);
    }
    const last = (segsY - 1) * 2;
    indices.push(last, last + 1, tipIdx);

    blade.setAttribute('position', new BufferAttribute(positions, 3));
    blade.setAttribute('color', new BufferAttribute(colors, 3));
    blade.setIndex(indices);
    blade.computeVertexNormals();
    const nonIdx = blade.toNonIndexed();
    blade.dispose();
    parts.push(nonIdx);
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) {
    if (p !== merged) p.dispose();
  }
  if (!merged) {
    throw new Error('Failed to build reed clump geometry');
  }
  return merged;
}

function colorizeGeometry(geom: BufferGeometry, bottomHex: string, topHex: string, minY: number, maxY: number): BufferGeometry {
  geom.deleteAttribute('uv');
  const nonIdx = geom.index ? geom.toNonIndexed() : geom;
  if (nonIdx !== geom) geom.dispose();

  const pos = nonIdx.getAttribute('position') as BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cBot = new Color(bottomHex);
  const cTop = new Color(topHex);
  const tmp = new Color();
  const span = Math.max(0.001, maxY - minY);

  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, (pos.getY(i) - minY) / span));
    tmp.copy(cBot).lerp(cTop, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  nonIdx.setAttribute('color', new BufferAttribute(colors, 3));
  nonIdx.computeVertexNormals();
  return nonIdx;
}

function buildCattailGeometry(): BufferGeometry {
  const stalk = new CylinderGeometry(0.009, 0.015, 1.04, 5);
  stalk.translate(0, 0.52, 0);
  const stalkCol = colorizeGeometry(stalk, '#344c20', '#587133', 0, 1.04);

  const head = new CylinderGeometry(0.028, 0.028, 0.19, 7);
  head.translate(0, 0.85, 0);
  const headCol = colorizeGeometry(head, '#432717', '#613c24', 0.75, 0.95);

  const spike = new CylinderGeometry(0.002, 0.007, 0.11, 5);
  spike.translate(0, 1.0, 0);
  const spikeCol = colorizeGeometry(spike, '#6b5c39', '#8c7a4d', 0.94, 1.06);

  const parts = [stalkCol, headCol, spikeCol];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) {
    if (p !== merged) p.dispose();
  }
  if (!merged) {
    throw new Error('Failed to build cattail geometry');
  }
  return merged;
}

function populateInstancedMesh(
  mesh: InstancedMesh | null,
  matrices: Float32Array,
  colors: Float32Array,
  count: number
): void {
  if (!mesh || count <= 0) return;
  if (!mesh.instanceColor || mesh.instanceColor.count !== count) {
    mesh.instanceColor = new InstancedBufferAttribute(
      new Float32Array(count * 3).fill(1),
      3
    );
  }
  (mesh.instanceMatrix.array as Float32Array).set(matrices);
  (mesh.instanceColor.array as Float32Array).set(colors);
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
}

export const ForestProps: React.FC = () => {
  const ready = useForestInitStore((s) => s.propsReady && s.texturesReady && s.envReady);
  if (!ready) return null;
  return <ForestPropsInner />;
};

const ForestPropsInner: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const { gl, camera, scene } = useThree();
  const groupRef = useRef<Group | null>(null);
  const layout = useMemo(() => getForestLayout(), []);
  const propGeoms = useMemo(() => getPropGeometries(), []);
  const textures = useMemo(() => getForestTextures(), []);

  const rockGeometry = useMemo(() => buildRock(733, qualityPreset === 'low' ? 2 : 4), [qualityPreset]);
  useEffect(() => () => rockGeometry.dispose(), [rockGeometry]);
  const rockRef = useRef<InstancedMesh | null>(null);
  const logRef = useRef<InstancedMesh | null>(null);

  const { rockMaterial, logMaterial } = useMemo(() => {
    const useDetail = qualityPreset !== 'low';
    const rockMat = buildRockMaterial(useDetail);

    const logMat = new MeshStandardMaterial({
      vertexColors: true,
      map: textures.barkMap,
      normalMap: useDetail ? textures.barkNormalMap : null,
      normalScale: useDetail ? new Vector2(0.75, 0.75) : undefined,
      roughness: 0.94,
      metalness: 0.0,
      side: FrontSide,
    });

    return { rockMaterial: rockMat, logMaterial: logMat };
  }, [qualityPreset, textures]);

  useEffect(() => {
    return () => {
      rockMaterial.dispose();
      logMaterial.dispose();
    };
  }, [rockMaterial, logMaterial]);

  // Populate rock & fallen log matrices directly from flat TypedArrays (zero GC overhead)
  useEffect(() => {
    const rockMesh = rockRef.current;
    if (rockMesh && layout.rockCount > 0) {
      populateInstancedMesh(
        rockMesh,
        layout.rockMatrices,
        layout.rockTints,
        layout.rockCount
      );
      rockMesh.count = Math.floor(
        layout.rockCount * PRESET_FRACTIONS[useSimulationStore.getState().qualityPreset]
      );
    }

    const logMesh = logRef.current;
    if (logMesh && layout.logCount > 0) {
      populateInstancedMesh(
        logMesh,
        layout.logMatrices,
        layout.logTints,
        layout.logCount
      );
      logMesh.count = Math.floor(
        layout.logCount * PRESET_FRACTIONS[useSimulationStore.getState().qualityPreset]
      );
    }
  }, [layout]);

  // Slice visible instance count cleanly with quality preset without regenerating geometry
  useEffect(() => {
    const fraction = PRESET_FRACTIONS[qualityPreset];
    const rockMesh = rockRef.current;
    if (rockMesh && layout.rockCount > 0) {
      if (!rockMesh.instanceColor) {
        populateInstancedMesh(
          rockMesh,
          layout.rockMatrices,
          layout.rockTints,
          layout.rockCount
        );
      }
      rockMesh.count = Math.floor(layout.rockCount * fraction);
    }
    const logMesh = logRef.current;
    if (logMesh && layout.logCount > 0) {
      if (!logMesh.instanceColor) {
        populateInstancedMesh(
          logMesh,
          layout.logMatrices,
          layout.logTints,
          layout.logCount
        );
      }
      logMesh.count = Math.floor(layout.logCount * fraction);
    }
  }, [qualityPreset, layout, rockGeometry]);

  const castPropShadow = qualityPreset === 'high';

  const boulderRef = useRef<InstancedMesh | null>(null);
  const cobbleRef = useRef<InstancedMesh | null>(null);
  const reedRef = useRef<InstancedMesh | null>(null);
  const cattailRef = useRef<InstancedMesh | null>(null);

  // Stones, gravel and reeds along the river, densest beside the picnic glade
  const bankData = useMemo(() => {
    const useDetail = qualityPreset !== 'low';

    const boulderGeo = buildRock(4109, useDetail ? 4 : 2).scale(0.5, 0.5, 0.5);
    const boulderMat = buildRockMaterial(useDetail);

    const cobbleGeo = buildCobbleGeometry();
    const cobbleMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.04,
      side: FrontSide,
    });

    const reedGeo = buildReedClumpGeometry();
    const reedMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.76,
      metalness: 0.0,
      side: DoubleSide,
    });

    const cattailGeo = buildCattailGeometry();
    const cattailMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.0,
      side: FrontSide,
    });

    const rng = createSeededRng(7919);
    const mat = new Matrix4();
    const posVec = new Vector3();
    const quat = new Quaternion();
    const euler = new Euler();
    const scaleVec = new Vector3();

    const place = (
      out: Float32Array,
      i: number,
      x: number,
      y: number,
      z: number,
      tilt: number,
      scale: [number, number, number]
    ) => {
      posVec.set(x, y, z);
      euler.set((rng() - 0.5) * tilt, rng() * Math.PI * 2, (rng() - 0.5) * tilt);
      quat.setFromEuler(euler);
      scaleVec.set(...scale);
      mat.compose(posVec, quat, scaleVec).toArray(out, i * 16);
    };
    /** Most stones lie near the glade (z = 100), a few far up the valley. */
    const alongRiver = (near: number, far: number) =>
      100 + (rng() * 2 - 1) * (rng() < 0.6 ? near : far);

    // 1) Boulders: half in the shallows, half on the bank
    const boulderCount = 150;
    const boulderMatrices = new Float32Array(boulderCount * 16);
    const boulderColors = new Float32Array(boulderCount * 3);
    for (let i = 0; i < boulderCount; i++) {
      const z = alongRiver(70, 420);
      let side = rng() < 0.5 ? -1 : 1;
      const off = -1.5 + rng() * 3.4;
      // the picnic bank stays walkable
      if (z > 92 && z < 112 && side < 0 && off > -0.9) side = 1;
      const x = riverCenterX(z) + side * (riverHalfWidth(z) + off);
      const base = 0.28 + Math.pow(rng(), 2.2) * 0.95;
      const sy = base * (0.45 + rng() * 0.4);
      place(boulderMatrices, i, x, sampleTerrainHeight(x, z) + sy * 0.12, z, 0.35, [
        base * (0.9 + rng() * 0.45),
        sy,
        base * (0.85 + rng() * 0.4),
      ]);
      const shade = (off < 0.2 ? 0.6 : 0.85) + rng() * 0.25;
      boulderColors.set([shade, shade * 0.98, shade * 0.94], i * 3);
    }

    // 2) Cobbles on the gravel edge
    const cobbleCount = 520;
    const cobbleMatrices = new Float32Array(cobbleCount * 16);
    const cobbleColors = new Float32Array(cobbleCount * 3);
    const cobblePalette = [new Color('#8a8373'), new Color('#6d7273'), new Color('#58554d')];
    for (let i = 0; i < cobbleCount; i++) {
      const z = alongRiver(45, 130);
      const side = rng() < 0.5 ? -1 : 1;
      const off = -1.1 + rng() * 2.9;
      const x = riverCenterX(z) + side * (riverHalfWidth(z) + off);
      const s = 0.5 + rng() * 1.2;
      place(cobbleMatrices, i, x, sampleTerrainHeight(x, z) + 0.012, z, 0.2, [
        s * (0.85 + rng() * 0.35),
        s * (0.6 + rng() * 0.4),
        s * (0.85 + rng() * 0.35),
      ]);
      const c = cobblePalette[i % cobblePalette.length];
      const k = off < 0.25 ? 0.62 : 0.9 + rng() * 0.18;
      cobbleColors.set([c.r * k, c.g * k, c.b * k], i * 3);
    }

    // 3) Reeds and cattails in still corners, away from the camp: [z, bank]
    const reedStands: Array<[number, number]> = [
      [121, -1],
      [127, 1],
      [88, 1],
      [141, 1],
      [76, 1],
      [152, -1],
    ];
    const reedCount = 72;
    const reedMatrices = new Float32Array(reedCount * 16);
    const reedColors = new Float32Array(reedCount * 3);
    const cattailCount = 34;
    const cattailMatrices = new Float32Array(cattailCount * 16);
    const cattailColors = new Float32Array(cattailCount * 3);
    const plant = (out: Float32Array, cols: Float32Array, i: number, spread: number) => {
      const [sz, side] = reedStands[i % reedStands.length];
      const z = sz + (rng() - 0.5) * spread;
      const x = riverCenterX(z) + side * (riverHalfWidth(z) - 0.5 + rng() * 0.9);
      const s = 0.8 + rng() * 0.45;
      place(out, i, x, sampleTerrainHeight(x, z) - 0.05, z, 0.12, [s, s * (0.88 + rng() * 0.3), s]);
      const tint = 0.84 + rng() * 0.26;
      cols.set([tint, tint, tint * 0.92], i * 3);
    };
    for (let i = 0; i < reedCount; i++) plant(reedMatrices, reedColors, i, 6);
    for (let i = 0; i < cattailCount; i++) plant(cattailMatrices, cattailColors, i, 4);

    return {
      boulderGeo,
      boulderMat,
      boulderCount,
      boulderMatrices,
      boulderColors,
      cobbleGeo,
      cobbleMat,
      cobbleCount,
      cobbleMatrices,
      cobbleColors,
      reedGeo,
      reedMat,
      reedCount,
      reedMatrices,
      reedColors,
      cattailGeo,
      cattailMat,
      cattailCount,
      cattailMatrices,
      cattailColors,
    };
  }, [qualityPreset]);

  useEffect(() => {
    const d = bankData;
    populateInstancedMesh(boulderRef.current, d.boulderMatrices, d.boulderColors, d.boulderCount);
    populateInstancedMesh(cobbleRef.current, d.cobbleMatrices, d.cobbleColors, d.cobbleCount);
    populateInstancedMesh(reedRef.current, d.reedMatrices, d.reedColors, d.reedCount);
    populateInstancedMesh(cattailRef.current, d.cattailMatrices, d.cattailColors, d.cattailCount);
    return () => {
      d.boulderGeo.dispose();
      d.boulderMat.dispose();
      d.cobbleGeo.dispose();
      d.cobbleMat.dispose();
      d.reedGeo.dispose();
      d.reedMat.dispose();
      d.cattailGeo.dispose();
      d.cattailMat.dispose();
    };
  }, [bankData]);

  useEffect(() => {
    let cancelled = false;
    const grp = groupRef.current;
    if (!grp) return;
    grp.visible = false;
    void compileObjectAsync(gl, grp, camera, scene, 2).then(() => {
      if (cancelled || !groupRef.current) return;
      groupRef.current.visible = true;
      useForestInitStore.getState().markSubsystemReady('propsGpuReady');
    });
    return () => {
      cancelled = true;
    };
  }, [gl, camera, scene, rockMaterial, logMaterial, bankData]);

  return (
    <group ref={groupRef} visible={false} name="forest-props">
      <instancedMesh
        ref={rockRef}
        args={[rockGeometry, undefined, Math.max(1, layout.rockCount)]}
        material={rockMaterial}
        castShadow={castPropShadow}
        receiveShadow={qualityPreset !== 'low'}
        frustumCulled={false}
      />
      <instancedMesh
        ref={logRef}
        args={[propGeoms.fallenLog, undefined, Math.max(1, layout.logCount)]}
        material={logMaterial}
        castShadow={castPropShadow}
        receiveShadow={qualityPreset !== 'low'}
        frustumCulled={false}
      />

      {/* Massif, waterfall and river */}
      <MountainRiver />
      <MossyRocks />
      <group name="river-banks">
        <instancedMesh
          ref={boulderRef}
          args={[bankData.boulderGeo, undefined, bankData.boulderCount]}
          material={bankData.boulderMat}
          castShadow={castPropShadow}
          receiveShadow={qualityPreset !== 'low'}
          frustumCulled={false}
        />
        <instancedMesh
          ref={cobbleRef}
          args={[bankData.cobbleGeo, undefined, bankData.cobbleCount]}
          material={bankData.cobbleMat}
          receiveShadow={qualityPreset !== 'low'}
          frustumCulled={false}
        />
        <instancedMesh
          ref={reedRef}
          args={[bankData.reedGeo, undefined, bankData.reedCount]}
          material={bankData.reedMat}
          castShadow={castPropShadow}
          receiveShadow={qualityPreset !== 'low'}
          frustumCulled={false}
        />
        <instancedMesh
          ref={cattailRef}
          args={[bankData.cattailGeo, undefined, bankData.cattailCount]}
          material={bankData.cattailMat}
          castShadow={castPropShadow}
          receiveShadow={qualityPreset !== 'low'}
          frustumCulled={false}
        />
      </group>
    </group>
  );
};

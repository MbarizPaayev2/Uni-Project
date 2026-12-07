'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  FrontSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Vector2,
} from 'three';
import { useSimulationStore } from '@/store/simulationStore';
import { sampleTerrainHeight } from './terrainMath';
import { getForestLayout, PRESET_FRACTIONS } from './forestDistribution';
import { getPropGeometries } from './propGeometries';
import { getForestTextures } from './proceduralTextures';

export const ForestProps: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const layout = useMemo(() => getForestLayout(), []);
  const propGeoms = useMemo(() => getPropGeometries(), []);
  const textures = useMemo(() => getForestTextures(), []);

  const rockRef = useRef<InstancedMesh | null>(null);
  const logRef = useRef<InstancedMesh | null>(null);

  const { rockMaterial, logMaterial } = useMemo(() => {
    const useDetail = qualityPreset !== 'low';
    const rockMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
      normalMap: useDetail ? textures.groundNormalMap : null,
      normalScale: useDetail ? new Vector2(0.45, 0.45) : undefined,
      side: FrontSide,
    });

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

  // Populate rock & fallen log matrices once on mount
  useEffect(() => {
    const rockMesh = rockRef.current;
    if (rockMesh) {
      if (!rockMesh.instanceColor) {
        rockMesh.instanceColor = new InstancedBufferAttribute(
          new Float32Array(layout.rocks.length * 3).fill(1),
          3
        );
      }
      for (let i = 0; i < layout.rocks.length; i++) {
        rockMesh.setMatrixAt(i, layout.rocks[i].matrix);
        rockMesh.setColorAt(i, layout.rocks[i].tint);
      }
      rockMesh.instanceMatrix.needsUpdate = true;
      if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
    }

    const logMesh = logRef.current;
    if (logMesh) {
      if (!logMesh.instanceColor) {
        logMesh.instanceColor = new InstancedBufferAttribute(
          new Float32Array(layout.logs.length * 3).fill(1),
          3
        );
      }
      for (let i = 0; i < layout.logs.length; i++) {
        logMesh.setMatrixAt(i, layout.logs[i].matrix);
        logMesh.setColorAt(i, layout.logs[i].tint);
      }
      logMesh.instanceMatrix.needsUpdate = true;
      if (logMesh.instanceColor) logMesh.instanceColor.needsUpdate = true;
    }
  }, [layout]);

  // Slice visible instance count cleanly with quality preset without regenerating geometry
  useEffect(() => {
    const fraction = PRESET_FRACTIONS[qualityPreset];
    if (rockRef.current) {
      rockRef.current.count = Math.floor(layout.rocks.length * fraction);
    }
    if (logRef.current) {
      logRef.current.count = Math.floor(layout.logs.length * fraction);
    }
  }, [qualityPreset, layout]);

  const castPropShadow = qualityPreset === 'high';

  const waterSurfaceRef = useRef<Mesh | null>(null);
  const pondData = useMemo(() => {
    const px = 15.5;
    const pz = 102.0;
    const rxScale = 1.06;
    const rzScale = 0.88;

    // Sample terrain across the oval footprint + wider rim so py clears coarse terrain triangles
    let maxGroundY = sampleTerrainHeight(px, pz);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      for (const rad of [4.7, 7.2]) {
        const sx = px + Math.cos(a) * rad * rxScale;
        const sz = pz + Math.sin(a) * rad * rzScale;
        const sy = sampleTerrainHeight(sx, sz);
        if (sy > maxGroundY) maxGroundY = sy;
      }
    }
    const py = maxGroundY + 0.28;

    // Custom oval basin + mossy shoreline embankment blending seamlessly into surrounding slope
    const segs = 32;
    const rings = [
      { r: 0.0, y: py - 0.36, mode: 'fixed' as const },
      { r: 3.4, y: py - 0.24, mode: 'fixed' as const },
      { r: 4.55, y: py - 0.03, mode: 'fixed' as const },
      { r: 5.15, y: py + 0.14, mode: 'fixed' as const },
      { r: 6.5, y: 0.0, mode: 'terrain' as const },
    ];
    const bankPos: number[] = [];
    const bankUv: number[] = [];
    const bankIdx: number[] = [];
    for (let rIdx = 0; rIdx < rings.length; rIdx++) {
      const ring = rings[rIdx];
      for (let s = 0; s <= segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const wob = 1.0 + Math.sin(ang * 3 + 0.7) * 0.04 + Math.cos(ang * 5) * 0.025;
        const wx = px + Math.cos(ang) * ring.r * rxScale * wob;
        const wz = pz + Math.sin(ang) * ring.r * rzScale * wob;
        const wy =
          ring.mode === 'terrain'
            ? sampleTerrainHeight(wx, wz) - 0.03
            : ring.y;
        bankPos.push(wx, wy, wz);
        bankUv.push(wx * 0.2, wz * 0.2);
      }
    }
    const stride = segs + 1;
    for (let rIdx = 0; rIdx < rings.length - 1; rIdx++) {
      for (let s = 0; s < segs; s++) {
        const a = rIdx * stride + s;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        bankIdx.push(a, c, b, b, c, d);
      }
    }
    const basinGeo = new BufferGeometry();
    basinGeo.setAttribute('position', new BufferAttribute(new Float32Array(bankPos), 3));
    basinGeo.setAttribute('uv', new BufferAttribute(new Float32Array(bankUv), 2));
    basinGeo.setIndex(bankIdx);
    basinGeo.computeVertexNormals();

    const waterGeo = new CylinderGeometry(4.58, 4.15, 0.05, 32);
    waterGeo.scale(rxScale, 1.0, rzScale);

    const boulderGeo = new DodecahedronGeometry(0.42, 1);
    const reedGeo = new CylinderGeometry(0.014, 0.02, 0.72, 5);
    const waterMat = new MeshStandardMaterial({
      color: '#1b5569',
      roughness: 0.08,
      metalness: 0.38,
      normalMap: textures.groundNormalMap,
      normalScale: new Vector2(0.16, 0.16),
      transparent: true,
      opacity: 0.9,
    });
    const basinMat = new MeshStandardMaterial({
      color: '#3f4a36',
      map: textures.groundMap,
      normalMap: textures.groundNormalMap,
      normalScale: new Vector2(0.45, 0.45),
      roughness: 0.94,
    });
    const pondBoulderMat = new MeshStandardMaterial({
      color: '#6e726c',
      map: textures.groundMap,
      normalMap: textures.groundNormalMap,
      normalScale: new Vector2(0.55, 0.55),
      roughness: 0.88,
      metalness: 0.06,
    });
    const reedMat = new MeshStandardMaterial({
      color: '#4e6b34',
      roughness: 0.85,
    });

    const boulders: Array<{ pos: [number, number, number]; scale: [number, number, number]; rotY: number }> = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (i % 2) * 0.14;
      const wob = 1.0 + Math.sin(a * 3 + 0.7) * 0.04 + Math.cos(a * 5) * 0.025;
      const rad = 4.95 + (i % 3) * 0.22;
      const bx = px + Math.cos(a) * rad * rxScale * wob;
      const bz = pz + Math.sin(a) * rad * rzScale * wob;
      boulders.push({
        pos: [bx, py + 0.12, bz],
        scale: [1.05 + (i % 3) * 0.3, 0.55 + (i % 2) * 0.22, 0.9 + (i % 4) * 0.18],
        rotY: a * 1.4,
      });
    }

    const reeds: Array<{ pos: [number, number, number]; tilt: number; rotY: number }> = [];
    for (let i = 0; i < 18; i++) {
      const a = 0.4 + i * 0.31;
      const wob = 1.0 + Math.sin(a * 3 + 0.7) * 0.04 + Math.cos(a * 5) * 0.025;
      const rad = 4.42 + (i % 3) * 0.18;
      const rx = px + Math.cos(a) * rad * rxScale * wob;
      const rz = pz + Math.sin(a) * rad * rzScale * wob;
      reeds.push({
        pos: [rx, py + 0.28, rz],
        tilt: 0.08 + (i % 3) * 0.06,
        rotY: a * 2.1,
      });
    }

    return {
      px,
      py,
      pz,
      waterGeo,
      basinGeo,
      boulderGeo,
      reedGeo,
      waterMat,
      basinMat,
      pondBoulderMat,
      reedMat,
      boulders,
      reeds,
    };
  }, [textures]);

  useFrame(() => {
    if (waterSurfaceRef.current) {
      const t = performance.now() * 0.0014;
      waterSurfaceRef.current.position.y = pondData.py + Math.sin(t) * 0.008;
      waterSurfaceRef.current.rotation.y = Math.sin(t * 0.35) * 0.012;
    }
  });

  useEffect(() => {
    return () => {
      pondData.waterGeo.dispose();
      pondData.basinGeo.dispose();
      pondData.boulderGeo.dispose();
      pondData.reedGeo.dispose();
      pondData.waterMat.dispose();
      pondData.basinMat.dispose();
      pondData.pondBoulderMat.dispose();
      pondData.reedMat.dispose();
    };
  }, [pondData]);

  return (
    <group name="forest-props">
      <instancedMesh
        ref={rockRef}
        args={[propGeoms.rockBoulder, rockMaterial, Math.max(1, layout.rocks.length)]}
        castShadow={castPropShadow}
        receiveShadow={qualityPreset !== 'low'}
        frustumCulled={false}
      />
      <instancedMesh
        ref={logRef}
        args={[propGeoms.fallenLog, logMaterial, Math.max(1, layout.logs.length)]}
        castShadow={castPropShadow}
        receiveShadow={qualityPreset !== 'low'}
        frustumCulled={false}
      />

      {/* Woodland Spring Pond (visible in Act 1 aerial & establishing shots) */}
      <group name="woodland-spring-pond">
        <mesh
          geometry={pondData.basinGeo}
          material={pondData.basinMat}
          receiveShadow
        />
        <mesh
          ref={waterSurfaceRef}
          geometry={pondData.waterGeo}
          material={pondData.waterMat}
          position={[pondData.px, pondData.py, pondData.pz]}
          receiveShadow
        />
        {pondData.boulders.map((b, idx) => (
          <mesh
            key={`pb-${idx}`}
            geometry={pondData.boulderGeo}
            material={pondData.pondBoulderMat}
            position={b.pos}
            scale={b.scale}
            rotation={[0.2, b.rotY, 0.1]}
            castShadow={castPropShadow}
            receiveShadow
          />
        ))}
        {pondData.reeds.map((r, idx) => (
          <mesh
            key={`pr-${idx}`}
            geometry={pondData.reedGeo}
            material={pondData.reedMat}
            position={r.pos}
            rotation={[r.tilt, r.rotY, r.tilt * 0.5]}
          />
        ))}
      </group>
    </group>
  );
};

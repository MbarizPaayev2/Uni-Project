'use client';

// Woodland spring pond: water surface, shoreline rocks, swaying reeds and
// lily pads. The depression itself (hole + muddy basin) is part of
// ForestTerrain so it shares the ground material.

import React, { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  Vector2,
} from 'three';
import { useSimulationStore } from '@/store/simulationStore';
import { createSeededRng, sampleTerrainHeight } from './terrainMath';
import { getForestTextures } from './proceduralTextures';
import {
  buildLilyPadGeometry,
  buildPondWaterGeometry,
  buildReedBladeGeometry,
  buildRockGeometry,
  getPondWaterY,
  POND,
  POND_WATERLINE_D,
  pondPoint,
} from './pond';

const timeUniform = { value: 0 };

export const WoodlandPond: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const textures = useMemo(() => getForestTextures(), []);

  const data = useMemo(() => {
    const waterY = getPondWaterY();
    const rng = createSeededRng(4711);

    // ── Water ──────────────────────────────────────────────
    const waterGeo = buildPondWaterGeometry();
    const waterMat = new MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      roughness: 0.12,
      metalness: 0.0,
      envMapIntensity: 0.25,
      depthWrite: false,
    });
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;')
        .replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;
           varying vec3 vWaterWorld;
           float wHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
           float wNoise(vec2 p) {
             vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
             return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
           }
           float wHeight(vec2 p) {
             return wNoise(p * 1.3 + vec2(uTime * 0.23, uTime * 0.11))
                  + 0.5 * wNoise(p * 2.9 + vec2(-uTime * 0.19, uTime * 0.31))
                  + 0.25 * wNoise(p * 6.1 + vec2(uTime * 0.37, -uTime * 0.29));
           }`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
           {
             // gentle wind ripples (finite-difference normal of a moving height field)
             vec2 wp = vWaterWorld.xz;
             float e = 0.08;
             float h0 = wHeight(wp);
             float hx = wHeight(wp + vec2(e, 0.0));
             float hz = wHeight(wp + vec2(0.0, e));
             vec3 rip = normalize(vec3(-(hx - h0) / e * 0.045, 1.0, -(hz - h0) / e * 0.045));
             normal = normalize((viewMatrix * vec4(rip, 0.0)).xyz);
           }`
        )
        .replace(
          '#include <opaque_fragment>',
          `// Fresnel: water is see-through looking down, mirror-like at grazing angles
           {
             float cosV = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
             float fres = 0.04 + 0.96 * pow(1.0 - cosV, 4.0);
             // reflected sky / canopy light
             vec3 skyRefl = mix(vec3(0.05, 0.07, 0.06), vec3(0.21, 0.26, 0.27), smoothstep(0.2, 0.95, 1.0 - cosV));
             // dappled canopy: patches of bright sky between dark tree reflections
             float canopy = smoothstep(0.35, 0.75, wNoise(vWaterWorld.xz * 0.45 + 3.1));
             skyRefl *= mix(0.6, 1.25, canopy);
             // body colour from diffuse light only (no broad sun specular washing it out)
             vec3 body = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
             outgoingLight = mix(body, skyRefl, clamp(fres * 0.75 + 0.06, 0.0, 0.8));
             // sun glints: the real (shadowed) sun specular, so glints only
             // appear where sunlight actually gets through the canopy
             vec3 glintC = reflectedLight.directSpecular * 0.45;
             outgoingLight += glintC;
             float glint = clamp(dot(glintC, vec3(0.33)), 0.0, 1.0);
             diffuseColor.a = clamp(diffuseColor.a + fres * 0.5 + glint, 0.0, 0.97);
           }
           #include <opaque_fragment>`
        );
    };
    waterMat.customProgramCacheKey = () => 'woodland-pond-water-v7';

    // ── Shoreline rocks: a few natural clusters, partly sunk ──
    const rockGeo = buildRockGeometry(3.7);
    const rockMat = new MeshStandardMaterial({
      vertexColors: true,
      color: '#a59c8c',
      roughness: 0.9,
      metalness: 0.02,
      normalMap: textures.groundNormalMap,
      normalScale: new Vector2(0.6, 0.6),
    });
    const rockClusters = [
      { a: 0.35, n: 4 },
      { a: 2.55, n: 3 },
      { a: 4.3, n: 5 },
    ];
    const rockMats: Matrix4[] = [];
    const dummy = new Object3D();
    for (const cl of rockClusters) {
      for (let i = 0; i < cl.n; i++) {
        const a = cl.a + (rng() - 0.5) * 0.32;
        const d = 0.9 + rng() * 0.22;
        const [x, z] = pondPoint(a, d);
        const s = i === 0 ? 0.42 + rng() * 0.22 : 0.13 + rng() * 0.2;
        const ground = d >= 1 ? sampleTerrainHeight(x, z) : waterY + (d - POND_WATERLINE_D) * 1.2;
        dummy.position.set(x, ground + s * 0.12, z);
        dummy.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI * 2, (rng() - 0.5) * 0.3);
        dummy.scale.set(s * (0.9 + rng() * 0.4), s * (0.8 + rng() * 0.5), s * (0.9 + rng() * 0.4));
        dummy.updateMatrix();
        rockMats.push(dummy.matrix.clone());
      }
    }

    // ── Reeds & sedges in clumps along the shallows ──
    const reedGeo = buildReedBladeGeometry();
    const reedMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.82,
      side: DoubleSide,
    });
    reedMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           {
             // sway grows with height; phase from the instance position
             vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
             float ph = ip.x * 1.7 + ip.z * 1.3;
             float k = position.y * position.y;
             transformed.x += sin(uTime * 1.6 + ph) * 0.06 * k;
             transformed.z += cos(uTime * 1.25 + ph * 0.7) * 0.04 * k;
           }`
        );
    };
    reedMat.customProgramCacheKey = () => 'woodland-pond-reed-v1';
    const reedClumps = [
      { a: 0.95, n: 70 },
      { a: 1.65, n: 45 },
      { a: 3.35, n: 80 },
      { a: 5.35, n: 55 },
    ];
    const reedMats: Matrix4[] = [];
    const cattailMats: Matrix4[] = [];
    for (const cl of reedClumps) {
      for (let i = 0; i < cl.n; i++) {
        const a = cl.a + (rng() - 0.5) * 0.36;
        const d = 0.8 + rng() * 0.2;
        const [x, z] = pondPoint(a, d);
        const base = d > POND_WATERLINE_D ? waterY + (d - POND_WATERLINE_D) * 1.1 : waterY - 0.25;
        const h = 0.55 + rng() * 0.75;
        dummy.position.set(x, base, z);
        dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
        dummy.scale.set(1, h + (d < POND_WATERLINE_D ? 0.25 : 0), 1);
        dummy.updateMatrix();
        reedMats.push(dummy.matrix.clone());
        if (i % 9 === 0) {
          // bulrush stem + brown seed head
          dummy.rotation.set((rng() - 0.5) * 0.12, 0, (rng() - 0.5) * 0.12);
          dummy.scale.set(1, 1, 1);
          dummy.position.set(x + 0.03, base + h * 0.95 + 0.25, z);
          dummy.updateMatrix();
          cattailMats.push(dummy.matrix.clone());
        }
      }
    }
    const cattailGeo = new CylinderGeometry(0.022, 0.022, 0.16, 6);
    cattailGeo.translate(0, 0.08, 0);
    const stemGeo = new CylinderGeometry(0.005, 0.007, 1, 4);
    stemGeo.translate(0, -0.5, 0);
    const cattailMat = new MeshStandardMaterial({ color: '#4a2e1a', roughness: 0.95 });
    const stemMat = new MeshStandardMaterial({ color: '#5b6b33', roughness: 0.85 });

    // ── Lily pads with a couple of flowers ──
    const lilyGeo = buildLilyPadGeometry();
    const lilyMat = new MeshStandardMaterial({
      color: '#3f6b2a',
      roughness: 0.45,
      side: DoubleSide,
    });
    const lilyMats: Matrix4[] = [];
    const flowerMats: Matrix4[] = [];
    for (const grp of [
      { a: 2.0, n: 9 },
      { a: 4.95, n: 7 },
    ]) {
      for (let i = 0; i < grp.n; i++) {
        const a = grp.a + (rng() - 0.5) * 0.5;
        const d = 0.45 + rng() * 0.32;
        const [x, z] = pondPoint(a, d);
        const s = 0.11 + rng() * 0.09;
        dummy.position.set(x, waterY + 0.006, z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(s, 1, s);
        dummy.updateMatrix();
        lilyMats.push(dummy.matrix.clone());
        if (i === 2) {
          dummy.position.set(x, waterY + 0.03, z);
          dummy.scale.set(0.055, 0.035, 0.055);
          dummy.updateMatrix();
          flowerMats.push(dummy.matrix.clone());
        }
      }
    }
    const flowerGeo = new SphereGeometry(1, 8, 6);
    const flowerMat = new MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.6, emissive: new Color('#2a2620') });

    return {
      waterY,
      waterGeo,
      waterMat,
      rockGeo,
      rockMat,
      rockMats,
      reedGeo,
      reedMat,
      reedMats,
      cattailGeo,
      cattailMat,
      cattailMats,
      stemGeo,
      stemMat,
      lilyGeo,
      lilyMat,
      lilyMats,
      flowerGeo,
      flowerMat,
      flowerMats,
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      for (const v of Object.values(data)) {
        if (v && typeof v === 'object' && 'dispose' in v && typeof v.dispose === 'function') v.dispose();
      }
    };
  }, [data]);

  useFrame((_, delta) => {
    timeUniform.value += Math.min(0.1, delta);
  });

  const setMatrices = (mats: Matrix4[]) => (mesh: InstancedMesh | null) => {
    if (!mesh) return;
    mats.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };

  const castShadow = qualityPreset === 'high';

  return (
    <group name="woodland-spring-pond">
      <instancedMesh
        ref={setMatrices(data.rockMats)}
        args={[data.rockGeo, data.rockMat, data.rockMats.length]}
        castShadow={castShadow}
        receiveShadow
      />
      <instancedMesh
        ref={setMatrices(data.reedMats)}
        args={[data.reedGeo, data.reedMat, data.reedMats.length]}
        receiveShadow
      />
      <instancedMesh
        ref={setMatrices(data.cattailMats)}
        args={[data.stemGeo, data.stemMat, data.cattailMats.length]}
      />
      <instancedMesh
        ref={setMatrices(data.cattailMats)}
        args={[data.cattailGeo, data.cattailMat, data.cattailMats.length]}
      />
      <instancedMesh
        ref={setMatrices(data.lilyMats)}
        args={[data.lilyGeo, data.lilyMat, data.lilyMats.length]}
        receiveShadow
      />
      <instancedMesh
        ref={setMatrices(data.flowerMats)}
        args={[data.flowerGeo, data.flowerMat, data.flowerMats.length]}
      />
      <mesh
        geometry={data.waterGeo}
        material={data.waterMat}
        position={[POND.x, data.waterY, POND.z]}
        renderOrder={2}
        receiveShadow
      />
    </group>
  );
};

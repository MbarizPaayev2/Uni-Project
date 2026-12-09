'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  BufferAttribute,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  LinearFilter,
  MeshStandardMaterial,
  PlaneGeometry,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
} from 'three';
import {
  GRID_SIZE,
  TERRAIN_SKIRT_SIZE,
  WORLD_SIZE_METERS,
  isInsideWorld,
  worldToGrid,
} from '@/lib/worldGrid';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useScenarioStore } from '@/store/scenarioStore';
import { useSimulationStore } from '@/store/simulationStore';
import {
  fbm2D,
  sampleForestDensityMask,
  sampleTerrainHeight,
  TERRAIN_MESH_SEGMENTS,
  sampleTerrainSlopeDegrees,
} from './terrainMath';
import { getForestTextures } from './proceduralTextures';
import { buildPondBasinGeometry, getPondWaterY, POND_GLSL } from './pond';


export const ForestTerrain: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  // Fixed resolution: every prop/character samples this exact surface
  // (see sampleTerrainHeight), so it must not change with the quality preset.
  const segments = TERRAIN_MESH_SEGMENTS;

  const textures = useMemo(() => getForestTextures(), []);
  const normalScale = useMemo(() => new Vector2(0.7, 0.7), []);

  // Continuous 100x100 GPU DataTexture synced directly with typed-array burn states
  const burnTexture = useMemo(() => {
    const tex = new DataTexture(
      fireRuntimeState.terrainBurnRGBA,
      GRID_SIZE,
      GRID_SIZE,
      RGBAFormat,
      UnsignedByteType
    );
    tex.magFilter = LinearFilter;
    tex.minFilter = LinearFilter;
    tex.wrapS = ClampToEdgeWrapping;
    tex.wrapT = ClampToEdgeWrapping;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
  }, []);

  const scenarioOverlayTexture = useMemo(() => {
    const tex = new DataTexture(
      fireRuntimeState.scenarioOverlayRGBA,
      GRID_SIZE,
      GRID_SIZE,
      RGBAFormat,
      UnsignedByteType
    );
    tex.magFilter = LinearFilter;
    tex.minFilter = LinearFilter;
    tex.wrapS = ClampToEdgeWrapping;
    tex.wrapT = ClampToEdgeWrapping;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
  }, []);

  const sharedTimeUniform = useMemo(() => ({ value: 0 }), []);
  const lastUploadedTexVersionRef = useRef(-1);
  const lastUploadedOverlayVersionRef = useRef(-1);
  const pointerDownXY = useRef<{ x: number; y: number } | null>(null);

  const [terrainMaterial, pondBasinMaterial] = useMemo(() => {
    const make = (basin: boolean) => {
    const useDetail = qualityPreset !== 'low';
    const mat = new MeshStandardMaterial({
      vertexColors: true,
      map: textures.groundMap,
      normalMap: useDetail ? textures.groundNormalMap : null,
      normalScale: useDetail ? normalScale : undefined,
      roughnessMap: useDetail ? textures.groundRoughnessMap : null,
      roughness: 0.94,
      metalness: 0.0,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uBurnMap = { value: burnTexture };
      shader.uniforms.uScenarioMap = { value: scenarioOverlayTexture };
      shader.uniforms.uFireTime = sharedTimeUniform;
      shader.uniforms.uWorldHalf = { value: WORLD_SIZE_METERS * 0.5 };
      shader.uniforms.uPondWaterY = { value: getPondWaterY() };
      if (basin) shader.defines = { ...(shader.defines ?? {}), POND_BASIN: '' };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vTerrainWorldPos;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D uBurnMap;
           uniform sampler2D uScenarioMap;
           uniform float uFireTime;
           uniform float uWorldHalf;
           uniform float uPondWaterY;
           varying vec3 vTerrainWorldPos;
           ${POND_GLSL}

           float tHash(vec2 p) {
             p = fract(p * vec2(127.1, 311.7));
             p += dot(p, p + 34.17);
             return fract(p.x * p.y);
           }
           float tNoise(vec2 p) {
             vec2 i = floor(p);
             vec2 f = fract(p);
             f = f * f * (3.0 - 2.0 * f);
             return mix(
               mix(tHash(i), tHash(i + vec2(1.0, 0.0)), f.x),
               mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), f.x),
               f.y
             );
           }`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
           // ── Woodland pond: the terrain has a real hole here; the basin mesh
           //    (same material, POND_BASIN) forms the muddy bank & bed ──
           float pondD = pondDist(vTerrainWorldPos.xz);
           float pondWetR = 0.0;
           #ifdef POND_BASIN
             float hW = vTerrainWorldPos.y - uPondWaterY;
             diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6, 0.57, 0.47), 0.85);
             float nearWater = 1.0 - smoothstep(0.03, 0.2, hW);
             diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.58, 0.5), nearWater);
             // shallow bed: brown silt; deeper: dark peaty mud
             float under = smoothstep(0.0, -0.6, hW);
             vec3 silt = mix(vec3(0.2, 0.17, 0.11), vec3(0.06, 0.07, 0.045), under);
             diffuseColor.rgb = mix(diffuseColor.rgb, silt, smoothstep(0.02, -0.08, hW) * 0.85);
             pondWetR = max(0.6, nearWater);
           #else
             if (pondD < 1.0) discard;
             float bankWet = 1.0 - smoothstep(1.0, 1.18, pondD);
             diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6, 0.57, 0.47), bankWet * 0.85);
             pondWetR = bankWet * 0.6;
           #endif

           // Break subtle macro-tiling on distant clearings + sample world-aligned burn & scenario maps ONCE
           float nMacro = tNoise(vTerrainWorldPos.xz * 0.045);
           float nMicro = tNoise(vTerrainWorldPos.xz * 0.24);
           diffuseColor.rgb *= (0.91 + nMacro * 0.16);

           vec4 burnSampleCached = vec4(0.0);
           float wetSampleCached = 0.0;
           vec2 gUv = (vTerrainWorldPos.xz + uWorldHalf) / (uWorldHalf * 2.0);
           if (gUv.x > 0.0 && gUv.x < 1.0 && gUv.y > 0.0 && gUv.y < 1.0) {
             // Organic perimeter noise eliminates 20m cell corners cleanly
             vec2 edgeWarp = vec2(
               tNoise(vTerrainWorldPos.xz * 0.085 + vec2(4.2, 1.7)) - 0.5,
               tNoise(vTerrainWorldPos.xz * 0.085 + vec2(-3.1, 8.9)) - 0.5
             ) * 0.011;
             burnSampleCached = texture2D(uBurnMap, clamp(gUv + edgeWarp, 0.002, 0.998));
             vec4 scenSample = texture2D(uScenarioMap, clamp(gUv + edgeWarp * 0.45, 0.002, 0.998));
             wetSampleCached = scenSample.g;

             float burnScorch = burnSampleCached.g;
             float burnChar = burnSampleCached.b;

             // Scorched dry amber litter before active front
             vec3 scorchCol = vec3(0.24, 0.16, 0.08) * (0.85 + nMicro * 0.3);
             diffuseColor.rgb = mix(diffuseColor.rgb, scorchCol, smoothstep(0.08, 0.75, burnScorch) * 0.72);

             // Charred forest floor + natural gray wood-ash speckles
             vec3 charSoil = vec3(0.032, 0.028, 0.026);
             vec3 ashSpeck = vec3(0.16, 0.155, 0.15);
             float ashMask = smoothstep(0.62, 0.88, nMicro) * 0.55;
             vec3 finalBurnGround = mix(charSoil, ashSpeck, ashMask);
             diffuseColor.rgb = mix(diffuseColor.rgb, finalBurnGround, smoothstep(0.05, 0.82, burnChar));

             // Excavated bare mineral earth firebreak containment trench + dark berm lip
             float fbRaw = scenSample.r;
             float fbCore = smoothstep(0.32, 0.76, fbRaw);
             float fbBerm = smoothstep(0.14, 0.34, fbRaw) * (1.0 - fbCore);
             vec3 trenchEarth = vec3(0.34, 0.25, 0.15) * (0.82 + nMicro * 0.34);
             vec3 bermDark = vec3(0.14, 0.1, 0.06);
             diffuseColor.rgb = mix(diffuseColor.rgb, bermDark, fbBerm * 0.75);
             diffuseColor.rgb = mix(diffuseColor.rgb, trenchEarth, fbCore * 0.92);

             // Dampened / water-cooled ground sheen
             float wetMask = smoothstep(0.05, 0.78, wetSampleCached);
             diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.54, 0.72, 0.86), wetMask * 0.65);
           }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           roughnessFactor *= mix(1.0, 0.5, pondWetR);`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float coalGlow = burnSampleCached.r * clamp(1.0 - wetSampleCached * 1.15, 0.0, 1.0);
           if (coalGlow > 0.05) {
             // Crisp narrow charcoal coal seams & glowing cinder specks (no spotted blobs)
             // Scattered glowing cinders in smouldering patches (the old ridge-noise
             // seam network read as a squiggly "lava web")
             float patchMask = smoothstep(0.45, 0.75, tNoise(vTerrainWorldPos.xz * 0.21 + vec2(7.3, -2.1)));
             float cinder = smoothstep(0.7, 0.93, tNoise(vTerrainWorldPos.xz * 1.9 + vec2(3.1, 5.7)));
             float fineCrack = cinder * (0.35 + 0.65 * patchMask);
             float pulse = 0.72 + 0.28 * sin(uFireTime * 5.2 + vTerrainWorldPos.x * 0.5 + vTerrainWorldPos.z * 0.4);
             vec3 deepEmber = vec3(0.68, 0.11, 0.008);
             vec3 brightCinder = vec3(1.0, 0.42, 0.04);
             vec3 emberCol = mix(deepEmber, brightCinder, fineCrack);
             totalEmissiveRadiance += emberCol * pow(coalGlow, 1.35) * (0.05 + fineCrack * 0.7) * pulse;
           }`
        );
    };
    mat.customProgramCacheKey = () => `forest-terrain-${qualityPreset}-v9${basin ? '-pond' : ''}`;
    if (basin) {
      // Sits just under the terrain where they overlap at the rim (no z-fight)
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = 1;
      mat.polygonOffsetUnits = 2;
    }
    return mat;
    };
    return [make(false), make(true)];
  }, [qualityPreset, textures, normalScale, burnTexture, scenarioOverlayTexture, sharedTimeUniform]);

  useEffect(() => {
    return () => {
      terrainMaterial.dispose();
      pondBasinMaterial.dispose();
    };
  }, [terrainMaterial, pondBasinMaterial]);

  useEffect(() => {
    return () => {
      burnTexture.dispose();
      scenarioOverlayTexture.dispose();
    };
  }, [burnTexture, scenarioOverlayTexture]);

  const [geometry, pondBasinGeometry] = useMemo(() => {
    const geom = new PlaneGeometry(
      TERRAIN_SKIRT_SIZE,
      TERRAIN_SKIRT_SIZE,
      segments,
      segments
    );
    geom.rotateX(-Math.PI / 2);

    const pos = geom.getAttribute('position') as BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const canopyDuff = new Color('#413c26');
    const clearingGrass = new Color('#717e43');
    const valleyMoss = new Color('#3b5530');
    const slopeScree = new Color('#7d7768');
    const outerFade = new Color('#3d4e38');
    const temp = new Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = sampleTerrainHeight(x, z);
      pos.setY(i, y);

      const slope = sampleTerrainSlopeDegrees(x, z);
      const density = sampleForestDensityMask(x, z);
      const patch = fbm2D(x * 0.012 + 4.2, z * 0.012 - 7.5, 2) * 0.5 + 0.5;

      temp.copy(clearingGrass).lerp(canopyDuff, Math.min(1, density * 1.15));

      if (y < 14 && slope < 12) {
        temp.lerp(valleyMoss, (1 - y / 14) * 0.45 * patch);
      }

      if (slope > 17) {
        const rockWeight = Math.min(1, (slope - 17) / 16);
        temp.lerp(slopeScree, rockWeight * 0.88);
      }

      const mod = 0.9 + patch * 0.22;
      temp.multiplyScalar(mod);

      if (!isInsideWorld(x, z)) {
        temp.lerp(outerFade, 0.35);
      }

      colors[i * 3] = temp.r;
      colors[i * 3 + 1] = temp.g;
      colors[i * 3 + 2] = temp.b;
    }

    geom.setAttribute('color', new BufferAttribute(colors, 3));
    geom.computeVertexNormals();

    // Pond basin, coloured from the very same terrain vertex colours so the
    // bank blends into the ground without a seam.
    const n = segments + 1;
    const cell = TERRAIN_SKIRT_SIZE / segments;
    const half = TERRAIN_SKIRT_SIZE / 2;
    const colorAt = (x: number, z: number): [number, number, number] => {
      const fx = (x + half) / cell;
      const fz = (z + half) / cell;
      const ix = Math.floor(fx);
      const iz = Math.floor(fz);
      const u = fx - ix;
      const v = fz - iz;
      const a = iz * n + ix;
      const out: [number, number, number] = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const ca = colors[a * 3 + k];
        const cd = colors[(a + 1) * 3 + k];
        const cb = colors[(a + n) * 3 + k];
        const cc = colors[(a + n + 1) * 3 + k];
        out[k] = u + v <= 1 ? ca + (cd - ca) * u + (cb - ca) * v : cc + (cb - cc) * (1 - u) + (cd - cc) * (1 - v);
      }
      return out;
    };
    const basin = buildPondBasinGeometry(colorAt);
    return [geom, basin] as const;
  }, [segments]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      pondBasinGeometry.dispose();
    };
  }, [geometry, pondBasinGeometry]);

  useFrame((_, delta) => {
    const store = useSimulationStore.getState();
    if (!store.isPaused) {
      sharedTimeUniform.value += Math.min(0.06, delta);
    }
    if (lastUploadedTexVersionRef.current !== fireRuntimeState.terrainTextureVersion) {
      lastUploadedTexVersionRef.current = fireRuntimeState.terrainTextureVersion;
      burnTexture.needsUpdate = true;
    }
    if (lastUploadedOverlayVersionRef.current !== fireRuntimeState.overlayTextureVersion) {
      lastUploadedOverlayVersionRef.current = fireRuntimeState.overlayTextureVersion;
      scenarioOverlayTexture.needsUpdate = true;
    }
  });

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownXY.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    const scen = useScenarioStore.getState();
    if (
      (scen.phase !== 'ACTIVE' && scen.phase !== 'OBJECTIVE_COMPLETED') ||
      scen.activeTool === 'NONE'
    ) {
      return;
    }
    const cell = worldToGrid(e.point.x, e.point.z);
    fireRuntimeState.hoverGrid = {
      col: cell.col,
      row: cell.row,
      x: e.point.x,
      y: e.point.y,
      z: e.point.z,
      inBounds: cell.inBounds,
    };
  };

  const handlePointerOut = () => {
    fireRuntimeState.hoverGrid = null;
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    // Ignore drag-orbit releases so orbiting never triggers accidental ignition or tools
    if (pointerDownXY.current) {
      const moved = Math.hypot(
        e.clientX - pointerDownXY.current.x,
        e.clientY - pointerDownXY.current.y
      );
      if (moved > 6) return;
    }

    const cell = worldToGrid(e.point.x, e.point.z);
    if (!cell.inBounds) return;

    // 1. Check active Phase 6 emergency response tools first
    const scen = useScenarioStore.getState();
    if (scen.phase === 'ACTIVE' || scen.phase === 'OBJECTIVE_COMPLETED') {
      if (scen.activeTool === 'WATER') {
        e.stopPropagation();
        scen.deployWaterAtCell(cell.col, cell.row, e.point.x, e.point.y, e.point.z);
        return;
      }
      if (scen.activeTool === 'FIREBREAK') {
        e.stopPropagation();
        const anchor = fireRuntimeState.firebreakAnchor;
        if (!anchor) {
          fireRuntimeState.firebreakAnchor = {
            col: cell.col,
            row: cell.row,
            x: e.point.x,
            y: e.point.y,
            z: e.point.z,
            inBounds: true,
          };
          scen.setFirebreakHasAnchor(true);
        } else {
          scen.commitFirebreakSegment(anchor.col, anchor.row, cell.col, cell.row);
        }
        return;
      }
    }

    // 2. Fallback to Phase 5 free simulation click-to-ignite mode
    const store = useSimulationStore.getState();
    if (!store.ignitionMode) return;
    e.stopPropagation();
    store.igniteAtCell(cell.col, cell.row, 1, true);
  };

  return (
    <>
      <mesh
        geometry={geometry}
        material={terrainMaterial}
        receiveShadow={qualityPreset !== 'low'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      />
      <mesh
        name="woodland-pond-basin"
        geometry={pondBasinGeometry}
        material={pondBasinMaterial}
        receiveShadow={qualityPreset !== 'low'}
      />
    </>
  );
};

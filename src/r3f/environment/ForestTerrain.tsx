'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  BufferAttribute,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
} from 'three';
import { compileObjectAsync } from './asyncShaderCompile';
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
import type { QualityPreset } from '@/types';
import { useForestInitStore } from '@/store/forestInitStore';
import {
  fbm2D,
  sampleForestDensityMask,
  sampleTerrainBaseHeight,
  sampleTerrainSlopeDegrees,
} from './terrainMath';
import { getForestTextures } from './proceduralTextures';
import type { TerrainWorkerBuffers } from './forestWorkerTypes';
import { ForestGrass } from './ForestGrass';
import { RIVER_GLSL, RIVER_SOURCE_Z } from './riverMath';
import { RIVER_CUTOUT_MARGIN, buildRiverBedGeometry } from './riverBedGeometry';

const RIVER_SOURCE_GLSL = RIVER_SOURCE_Z.toFixed(1);

export const TERRAIN_SEGMENTS: Record<QualityPreset, number> = {
  high: 180,
  medium: 128,
  low: 84,
};

let cachedTerrainBuffers: TerrainWorkerBuffers | null = null;

export function hydrateTerrainBuffers(bufs: TerrainWorkerBuffers): void {
  cachedTerrainBuffers = bufs;
}

export function clearTerrainBuffersCache(): void {
  cachedTerrainBuffers = null;
}

export const ForestTerrain: React.FC = () => {
  const ready = useForestInitStore((s) => s.terrainReady && s.texturesReady && s.envReady);
  if (!ready) return null;
  return <ForestTerrainInner />;
};

const ForestTerrainInner: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const segments = TERRAIN_SEGMENTS[qualityPreset];
  const { gl, camera, scene } = useThree();
  const meshRef = useRef<Mesh | null>(null);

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

  const terrainMaterial = useMemo(() => {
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

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute float aRiverStrip;
           varying float vRiverStrip;
           varying vec3 vTerrainWorldPos;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vRiverStrip = aRiverStrip;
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
           varying float vRiverStrip;
           varying vec3 vTerrainWorldPos;
           ${RIVER_GLSL}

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
          `// The coarse triangles make way for the fine river-bed strip
           if (vRiverStrip < 0.5 && vTerrainWorldPos.z > ${RIVER_SOURCE_GLSL}
               && riverBank(vTerrainWorldPos.xz) < ${RIVER_CUTOUT_MARGIN.toFixed(2)}) discard;
           #include <map_fragment>
           // Break subtle macro-tiling on distant clearings + sample world-aligned burn & scenario maps ONCE
           float nMacro = tNoise(vTerrainWorldPos.xz * 0.045);
           float nMicro = tNoise(vTerrainWorldPos.xz * 0.24);
           diffuseColor.rgb *= (0.91 + nMacro * 0.16);

           vec4 burnSampleCached = vec4(0.0);
           float wetSampleCached = 0.0;
           vec2 gUv = (vTerrainWorldPos.xz + uWorldHalf) / (uWorldHalf * 2.0);
           if (gUv.x > 0.0 && gUv.x < 1.0 && gUv.y > 0.0 && gUv.y < 1.0) {
             // 2-octave FBM domain warp + rotated 5-tap blur kernel dissolves 20m grid corners completely
             vec2 edgeWarp = (
               vec2(
                 tNoise(vTerrainWorldPos.xz * 0.042 + vec2(4.2, 1.7)) - 0.5,
                 tNoise(vTerrainWorldPos.xz * 0.042 + vec2(-3.1, 8.9)) - 0.5
               ) * 0.65 +
               vec2(
                 tNoise(vTerrainWorldPos.xz * 0.13 - vec2(6.4, 2.3)) - 0.5,
                 tNoise(vTerrainWorldPos.xz * 0.13 + vec2(9.1, -4.8)) - 0.5
               ) * 0.35
             ) * 0.018;
             vec2 bUv = gUv + edgeWarp;
             float kr = 0.0085;
             burnSampleCached = (
               texture2D(uBurnMap, clamp(bUv, 0.002, 0.998)) * 2.0 +
               texture2D(uBurnMap, clamp(bUv + vec2(kr * 0.86, kr * 0.5), 0.002, 0.998)) +
               texture2D(uBurnMap, clamp(bUv + vec2(-kr * 0.86, kr * 0.5), 0.002, 0.998)) +
               texture2D(uBurnMap, clamp(bUv + vec2(kr * 0.5, -kr * 0.86), 0.002, 0.998)) +
               texture2D(uBurnMap, clamp(bUv + vec2(-kr * 0.5, -kr * 0.86), 0.002, 0.998))
             ) / 6.0;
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
             diffuseColor.rgb = mix(diffuseColor.rgb, finalBurnGround, smoothstep(0.14, 0.86, burnChar + (nMicro - 0.5) * 0.14));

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
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float coalGlow = burnSampleCached.r * clamp(1.0 - wetSampleCached * 1.15, 0.0, 1.0);
           if (coalGlow > 0.05) {
             // High-frequency pine-needle & twig cinder specks localized at the active coal front (no lava rings)
             float fineBed = tNoise(vTerrainWorldPos.xz * 4.8) * tNoise(vTerrainWorldPos.xz * 9.4 + vec2(3.7, -5.1));
             float cinderSpecks = smoothstep(0.26, 0.72, fineBed);
             float emberBed = pow(clamp(tNoise(vTerrainWorldPos.xz * 1.85), 0.0, 1.0), 2.2);
             float pulse = 0.74 + 0.26 * sin(uFireTime * 5.2 + vTerrainWorldPos.x * 0.65 + vTerrainWorldPos.z * 0.55);
             vec3 deepCharCoal = vec3(0.42, 0.06, 0.004);
             vec3 hotCinder = vec3(1.0, 0.36, 0.03);
             vec3 emberCol = mix(deepCharCoal, hotCinder, cinderSpecks);
             totalEmissiveRadiance += emberCol * pow(coalGlow, 1.45) * (0.04 + emberBed * 0.16 + cinderSpecks * 0.78) * pulse;
           }`
        );
    };
    mat.customProgramCacheKey = () => `forest-terrain-${qualityPreset}-v7`;
    return mat;
  }, [qualityPreset, textures, normalScale, burnTexture, scenarioOverlayTexture, sharedTimeUniform]);

  useEffect(() => {
    return () => {
      terrainMaterial.dispose();
    };
  }, [terrainMaterial]);

  useEffect(() => {
    return () => {
      burnTexture.dispose();
      scenarioOverlayTexture.dispose();
    };
  }, [burnTexture, scenarioOverlayTexture]);

  const geometry = useMemo(() => {
    const geom = new PlaneGeometry(
      TERRAIN_SKIRT_SIZE,
      TERRAIN_SKIRT_SIZE,
      segments,
      segments
    );
    geom.rotateX(-Math.PI / 2);

    const pos = geom.getAttribute('position') as BufferAttribute;
    if (
      cachedTerrainBuffers &&
      cachedTerrainBuffers.segments === segments &&
      cachedTerrainBuffers.heights.length === pos.count
    ) {
      const hArr = cachedTerrainBuffers.heights;
      for (let i = 0; i < pos.count; i++) {
        pos.setY(i, hArr[i]);
      }
      geom.setAttribute(
        'color',
        new BufferAttribute(new Float32Array(cachedTerrainBuffers.colors), 3)
      );
      geom.computeVertexNormals();
      return geom;
    }

    const colors = new Float32Array(pos.count * 3);

    const canopyDuff = new Color('#352f1e');
    const clearingGrass = new Color('#56622f');
    const valleyMoss = new Color('#304628');
    const slopeScree = new Color('#7d7768');
    const outerFade = new Color('#3d4e38');
    const temp = new Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = sampleTerrainBaseHeight(x, z);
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
    return geom;
  }, [segments]);

  const riverBedGeometry = useMemo(
    () => buildRiverBedGeometry(geometry, segments),
    [geometry, segments]
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      riverBedGeometry.dispose();
    };
  }, [geometry, riverBedGeometry]);

  useEffect(() => {
    let cancelled = false;
    const mesh = meshRef.current;
    if (!mesh) return;
    mesh.visible = false;
    void compileObjectAsync(gl, mesh, camera, scene).then(() => {
      if (cancelled || !meshRef.current) return;
      meshRef.current.visible = true;
      useForestInitStore.getState().markSubsystemReady('terrainGpuReady');
    });
    return () => {
      cancelled = true;
    };
  }, [gl, camera, scene, terrainMaterial, geometry]);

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
        ref={meshRef}
        visible={false}
        geometry={geometry}
        material={terrainMaterial}
        receiveShadow={qualityPreset !== 'low'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        {/* River channel (child: shows, and takes clicks, together with the terrain) */}
        <mesh
          geometry={riverBedGeometry}
          material={terrainMaterial}
          receiveShadow={qualityPreset !== 'low'}
        />
      </mesh>
      <ForestGrass
        terrainGeometry={geometry}
        segments={segments}
        qualityPreset={qualityPreset}
        burnTexture={burnTexture}
        scenarioOverlayTexture={scenarioOverlayTexture}
        groundMap={textures.groundMap}
      />
    </>
  );
};

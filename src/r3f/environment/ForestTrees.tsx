'use client';

import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  DoubleSide,
  FrontSide,
  Group,
  BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Vector2,
  Vector3,
} from 'three';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { GRID_SIZE } from '@/lib/worldGrid';
import { useForestInitStore } from '@/store/forestInitStore';
import { useSimulationStore } from '@/store/simulationStore';
import type { QualityPreset } from '@/types';
import {
  compileObjectAsync,
  precompileShadowDepthShadersAsync,
} from './asyncShaderCompile';
import { getForestTextures } from './proceduralTextures';
import {
  getForestLayout,
  PRESET_FRACTIONS,
} from './forestDistribution';
import {
  getTreeArchetypeGeometries,
  TREE_ARCHETYPES,
  type TreeArchetype,
} from './treeGeometries';

const LOD_DISTANCES: Record<QualityPreset, { lod1: number; lod2: number }> = {
  high: { lod1: 145, lod2: 420 },
  medium: { lod1: 115, lod2: 330 },
  low: { lod1: 90, lod2: 260 },
};

type LODTier = 0 | 1 | 2;

interface ArchetypeMeshRefs {
  wood: [InstancedMesh | null, InstancedMesh | null, InstancedMesh | null];
  foliage: [InstancedMesh | null, InstancedMesh | null, InstancedMesh | null];
}

function initInstanceBuffers(mesh: InstancedMesh | null, capacity: number) {
  if (!mesh || capacity <= 0) return;
  if (!mesh.instanceColor || mesh.instanceColor.count !== capacity) {
    const arr = new Float32Array(capacity * 3).fill(1);
    mesh.instanceColor = new InstancedBufferAttribute(arr, 3);
  }
  if (!mesh.geometry.getAttribute('aTreeBurn')) {
    mesh.geometry.setAttribute(
      'aTreeBurn',
      new InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
    );
  }
}

export const ForestTrees: React.FC = () => {
  const ready = useForestInitStore((s) => s.treesReady && s.texturesReady && s.envReady);
  if (!ready) return null;
  return <ForestTreesInner />;
};

const ForestTreesInner: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const { camera, gl, scene } = useThree();
  const groupRef = useRef<Group | null>(null);
  const shadersCompiledRef = useRef(false);
  const initialPackIndexRef = useRef(0);

  const layout = useMemo(() => getForestLayout(), []);
  const geometries = useMemo(() => getTreeArchetypeGeometries(), []);
  const textures = useMemo(() => getForestTextures(), []);

  const sharedTimeUniform = useMemo(() => ({ value: 0 }), []);
  const sharedWindUniform = useMemo(() => ({ value: 0.25 }), []);

  // Shared wood & alpha-cutout foliage materials enhanced with per-instance burn transition shader
  const { woodMaterial, foliageMaterial } = useMemo(() => {
    const useDetail = qualityPreset !== 'low';

    const woodMat = new MeshStandardMaterial({
      vertexColors: true,
      map: textures.barkMap,
      normalMap: useDetail ? textures.barkNormalMap : null,
      normalScale: useDetail ? new Vector2(0.85, 0.85) : undefined,
      roughness: 0.94,
      metalness: 0.0,
      side: FrontSide,
    });

    woodMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTreeTime = sharedTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute vec3 aTreeBurn;
           varying vec3 vWoodBurn;
           varying vec3 vWoodLocal;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vWoodBurn = aTreeBurn;
           vWoodLocal = position;
           if (aTreeBurn.z > 1.5) {
             transformed *= 0.0001;
             transformed.y -= 100.0;
           }`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTreeTime;
           varying vec3 vWoodBurn;
           varying vec3 vWoodLocal;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float charAmt = clamp(vWoodBurn.z * 0.95 + vWoodBurn.x * 0.25, 0.0, 1.0);
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.04, 0.038), charAmt);`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float barkGlow = vWoodBurn.y;
           if (barkGlow > 0.02) {
             float ang = atan(vWoodLocal.z, vWoodLocal.x);
             float vertFurrow = sin(ang * 13.0 + sin(vWoodLocal.y * 1.9 + ang) * 1.35);
             float emberPatch = 0.5 + 0.5 * sin(vWoodLocal.y * 2.4 + ang * 2.0);
             float cracks = smoothstep(0.45, 0.92, vertFurrow) * smoothstep(0.28, 0.88, emberPatch);
             float basalFade = mix(1.0, 0.32, smoothstep(0.15, 0.92, clamp(vWoodLocal.y, 0.0, 1.0)));
             float flicker = 0.76 + 0.24 * sin(uTreeTime * 6.5 + vWoodLocal.y * 2.2 + ang);
             totalEmissiveRadiance += vec3(0.95, 0.28, 0.03) * barkGlow * cracks * basalFade * flicker * 0.95;
           }`
        );
    };
    woodMat.customProgramCacheKey = () => `forest-wood-${qualityPreset}-v6`;

    const foliageMat = new MeshStandardMaterial({
      vertexColors: true,
      map: textures.foliageMap,
      alphaTest: qualityPreset === 'low' ? 0.34 : 0.42,
      roughness: 0.84,
      metalness: 0.0,
      side: DoubleSide,
    });

    foliageMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTreeTime = sharedTimeUniform;
      shader.uniforms.uWindAmp = sharedWindUniform;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTreeTime;
           uniform float uWindAmp;
           attribute vec3 aTreeBurn;
           varying vec3 vFoliageBurn;
           varying float vFoliageDist;
           varying vec3 vFoliageWorld;
           varying float vFoliageH;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vFoliageBurn = aTreeBurn;
           if (aTreeBurn.z > 1.5) {
             transformed *= 0.0001;
             transformed.y -= 100.0;
           } else {
             float swayH = clamp(position.y * 0.06, 0.0, 1.2);
             float gust = sin(uTreeTime * 2.1 + position.x * 0.8 + position.z * 0.7);
             transformed.x += gust * swayH * (0.08 + uWindAmp * 0.22 + aTreeBurn.y * 0.14);
             float wiltScale = 1.0 - aTreeBurn.z * 0.18;
             transformed *= wiltScale;
           }
           vFoliageH = position.y;
           vec4 fWorld = vec4(transformed, 1.0);
           #ifdef USE_INSTANCING
             fWorld = instanceMatrix * fWorld;
           #endif
           vFoliageWorld = (modelMatrix * fWorld).xyz;`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
           vFoliageDist = -mvPosition.z;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTreeTime;
           varying vec3 vFoliageBurn;
           varying float vFoliageDist;
           varying vec3 vFoliageWorld;
           varying float vFoliageH;
           float fHash(vec3 p) {
             p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13));
             p *= 17.0;
             return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
           }
           float fNoise(vec3 x) {
             vec3 i = floor(x);
             vec3 f = fract(x);
             f = f * f * (3.0 - 2.0 * f);
             return mix(
               mix(mix(fHash(i), fHash(i + vec3(1.0, 0.0, 0.0)), f.x),
                   mix(fHash(i + vec3(0.0, 1.0, 0.0)), fHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
               mix(mix(fHash(i + vec3(0.0, 0.0, 1.0)), fHash(i + vec3(1.0, 0.0, 1.0)), f.x),
                   mix(fHash(i + vec3(0.0, 1.0, 1.0)), fHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
           }`
        )
        .replace(
          '#include <alphatest_fragment>',
          `           // Distance-aware alpha mipmap preservation reduces silhouette pixel shimmer on Low DPR=1
           float mipBoost = clamp(1.0 + vFoliageDist * 0.0014, 1.0, 1.48);
           float dynamicCutoff = alphaTest + vFoliageBurn.z * 0.2 + fCharred * (0.14 + fFine * 0.3);
           if ( diffuseColor.a * mipBoost < dynamicCutoff ) discard;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           // Fire eats a crown branch by branch, from below: every spot has its own burn moment
           float fDry = 0.0;
           float fCharred = 0.0;
           float fEdge = 0.0;
           float fFine = 0.5;
           if (vFoliageBurn.x + vFoliageBurn.y + vFoliageBurn.z > 0.02) {
             fFine = fNoise(vFoliageWorld * 5.2);
             float coarse = fNoise(vFoliageWorld * 0.85) * 0.68 + fNoise(vFoliageWorld * 2.3) * 0.32;
             float order = clamp(coarse * 0.82 + clamp(vFoliageH * 0.035, 0.0, 0.3) - 0.06, 0.0, 1.0);
             float heat = max(vFoliageBurn.x * 0.82, vFoliageBurn.y * 0.9);
             fDry = smoothstep(order * 0.9, order * 0.9 + 0.3, heat);
             float burned = max(vFoliageBurn.z * 1.15, vFoliageBurn.y * 0.62);
             fCharred = smoothstep(order * 0.95, order * 0.95 + 0.16, burned);
             fEdge = smoothstep(order * 0.95 - 0.1, order * 0.95 + 0.02, burned) * (1.0 - smoothstep(0.15, 0.75, fCharred));
           }
           vec3 driedNeedles = mix(vec3(0.17, 0.125, 0.05), vec3(0.27, 0.165, 0.065), fFine);
           vec3 charNeedles = mix(vec3(0.012, 0.011, 0.010), vec3(0.045, 0.038, 0.032), fFine);
           float leafLuma = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
           diffuseColor.rgb = mix(diffuseColor.rgb, driedNeedles * (0.45 + leafLuma * 4.5), fDry * 0.88);
           diffuseColor.rgb = mix(diffuseColor.rgb, charNeedles, fCharred);`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           if (vFoliageBurn.y > 0.04) {
             // Only the thin line where fire is eating the needles glows
             float flick = 0.55 + 0.45 * sin(uTreeTime * 7.0 + vFoliageWorld.y * 3.1 + vFoliageWorld.x * 2.3);
             float spark = smoothstep(0.52, 0.86, fFine);
             totalEmissiveRadiance += vec3(1.0, 0.27, 0.03) * fEdge * spark * min(1.0, vFoliageBurn.y * 1.8) * (0.5 + flick) * 1.15;
             totalEmissiveRadiance += vec3(0.5, 0.08, 0.01) * fCharred * smoothstep(0.74, 0.95, fFine) * vFoliageBurn.y * flick * 0.5;
           }`
        );
    };
    foliageMat.customProgramCacheKey = () => `forest-foliage-${qualityPreset}-v8`;

    return { woodMaterial: woodMat, foliageMaterial: foliageMat };
  }, [qualityPreset, textures, sharedTimeUniform, sharedWindUniform]);

  useEffect(() => {
    return () => {
      woodMaterial.dispose();
      foliageMaterial.dispose();
    };
  }, [woodMaterial, foliageMaterial]);

  const refs = useRef<Record<TreeArchetype, ArchetypeMeshRefs>>({
    tallPine: { wood: [null, null, null], foliage: [null, null, null] },
    spruce: { wood: [null, null, null], foliage: [null, null, null] },
    densePine: { wood: [null, null, null], foliage: [null, null, null] },
    broadleaf: { wood: [null, null, null], foliage: [null, null, null] },
    youngTree: { wood: [null, null, null], foliage: [null, null, null] },
  });

  // Per-tree continuous burn visual buffer indexed by treeIdx [scorch, glow, charLoss]
  const treeBurnStates = useMemo(
    () => new Float32Array(layout.treeCount * 3),
    [layout.treeCount]
  );
  // Reverse O(1) lookup from treeIdx -> current active LOD tier + slot
  const treeActiveTier = useMemo(
    () => new Int8Array(layout.treeCount).fill(-1),
    [layout.treeCount]
  );
  const treeActiveSlot = useMemo(
    () => new Uint16Array(layout.treeCount),
    [layout.treeCount]
  );

  const lastCamPos = useRef(new Vector3(99999, 99999, 99999));
  const lastPreset = useRef<QualityPreset | null>(null);
  // Staggered LOD repack: one archetype per frame against a frozen camera snapshot
  const repackCursorRef = useRef(TREE_ARCHETYPES.length);
  const repackCamRef = useRef({ x: 0, z: 0 });
  const lastTreeVersion = useRef(-1);
  const lastEpochRef = useRef(-1);
  const lastResetCountRef = useRef(-1);
  const dirtyMeshMask = useMemo(
    () => new Uint8Array(TREE_ARCHETYPES.length * 3),
    []
  );

  const tryRevealTrees = useCallback(() => {
    if (
      shadersCompiledRef.current &&
      initialPackIndexRef.current >= TREE_ARCHETYPES.length &&
      groupRef.current
    ) {
      groupRef.current.visible = true;
      useForestInitStore.getState().markSubsystemReady('treesGpuReady');
    }
  }, []);

  useEffect(() => {
    for (const arch of TREE_ARCHETYPES) {
      const cap = Math.max(1, layout.indicesByArchetype[arch].length);
      const archRefs = refs.current[arch];
      for (const tier of [0, 1, 2] as const) {
        initInstanceBuffers(archRefs.wood[tier], cap);
        initInstanceBuffers(archRefs.foliage[tier], cap);
      }
    }
    treeActiveTier.fill(-1);
    initialPackIndexRef.current = 0;
    repackCursorRef.current = TREE_ARCHETYPES.length;
    lastCamPos.current.set(99999, 99999, 99999);
  }, [layout, treeActiveTier]);

  useEffect(() => {
    lastPreset.current = null;
  }, [qualityPreset]);

  useEffect(() => {
    let cancelled = false;
    const grp = groupRef.current;
    if (!grp) return;
    shadersCompiledRef.current = false;
    grp.visible = false;

    void (async () => {
      if (qualityPreset !== 'low') {
        await precompileShadowDepthShadersAsync(
          gl,
          camera,
          scene,
          textures.foliageMap,
          0.42
        );
      }
      if (cancelled || !groupRef.current) return;
      await compileObjectAsync(gl, groupRef.current, camera, scene, 6);
      if (cancelled) return;
      shadersCompiledRef.current = true;
      tryRevealTrees();
    })();

    return () => {
      cancelled = true;
    };
  }, [gl, camera, scene, woodMaterial, foliageMaterial, qualityPreset, textures, tryRevealTrees]);

  const packArchetypeLODs = useCallback(
    (
      arch: TreeArchetype,
      camX: number,
      camZ: number,
      fraction: number,
      lod1Sq: number,
      lod2Sq: number
    ) => {
      const list = layout.indicesByArchetype[arch];
      const activeTotal = Math.floor(list.length * fraction);
      const archRefs = refs.current[arch];
      const { treeMatrices, treeTints, treePositions, treeCellIndices } = layout;

      const counts: [number, number, number] = [0, 0, 0];
      const cap = Math.max(1, list.length);
      for (const tier of [0, 1, 2] as const) {
        const wMesh = archRefs.wood[tier];
        const fMesh = archRefs.foliage[tier];
        if (wMesh && !wMesh.instanceColor) initInstanceBuffers(wMesh, cap);
        if (fMesh && !fMesh.instanceColor) initInstanceBuffers(fMesh, cap);
      }

      for (let i = 0; i < activeTotal; i++) {
        const tIdx = list[i];
        const dx = treePositions[tIdx * 3] - camX;
        const dz = treePositions[tIdx * 3 + 2] - camZ;
        const d2 = dx * dx + dz * dz;

        const tier: LODTier = d2 < lod1Sq ? 0 : d2 < lod2Sq ? 1 : 2;
        const slot = counts[tier];
        counts[tier] += 1;

        treeActiveTier[tIdx] = tier;
        treeActiveSlot[tIdx] = slot;

        const isCleared = fireRuntimeState.cellFirebreak[treeCellIndices[tIdx]] === 1;
        const b0 = isCleared ? 0 : treeBurnStates[tIdx * 3 + 0];
        const b1 = isCleared ? 0 : treeBurnStates[tIdx * 3 + 1];
        const b2 = isCleared ? 2.0 : treeBurnStates[tIdx * 3 + 2];

        const wMesh = archRefs.wood[tier];
        const fMesh = archRefs.foliage[tier];
        const mSrc = tIdx * 16;
        const mDst = slot * 16;
        const cDst = slot * 3;

        if (wMesh) {
          const matArrW = wMesh.instanceMatrix.array as Float32Array;
          for (let m = 0; m < 16; m++) matArrW[mDst + m] = treeMatrices[mSrc + m];
          if (wMesh.instanceColor) {
            const colArrW = wMesh.instanceColor.array as Float32Array;
            colArrW[cDst] = 1;
            colArrW[cDst + 1] = 1;
            colArrW[cDst + 2] = 1;
          }
          const wAttr = wMesh.geometry.getAttribute('aTreeBurn') as InstancedBufferAttribute | undefined;
          if (wAttr) wAttr.setXYZ(slot, b0, b1, b2);
        }
        if (fMesh) {
          const matArrF = fMesh.instanceMatrix.array as Float32Array;
          for (let m = 0; m < 16; m++) matArrF[mDst + m] = treeMatrices[mSrc + m];
          if (fMesh.instanceColor) {
            const colArrF = fMesh.instanceColor.array as Float32Array;
            const cSrc = tIdx * 3;
            colArrF[cDst] = treeTints[cSrc];
            colArrF[cDst + 1] = treeTints[cSrc + 1];
            colArrF[cDst + 2] = treeTints[cSrc + 2];
          }
          const fAttr = fMesh.geometry.getAttribute('aTreeBurn') as InstancedBufferAttribute | undefined;
          if (fAttr) fAttr.setXYZ(slot, b0, b1, b2);
        }
      }

      // Upload only the packed [0, count) slice of each buffer, not the full capacity
      const markRange = (attr: BufferAttribute | InstancedBufferAttribute | null | undefined, c: number) => {
        if (!attr) return;
        attr.clearUpdateRanges();
        if (c > 0) attr.addUpdateRange(0, c * attr.itemSize);
        attr.needsUpdate = true;
      };

      for (const tier of [0, 1, 2] as const) {
        const c = counts[tier];
        const wMesh = archRefs.wood[tier];
        const fMesh = archRefs.foliage[tier];

        if (wMesh) {
          wMesh.count = c;
          wMesh.visible = c > 0;
          markRange(wMesh.instanceMatrix, c);
          markRange(wMesh.instanceColor, c);
          markRange(wMesh.geometry.getAttribute('aTreeBurn') as InstancedBufferAttribute | undefined, c);
        }
        if (fMesh) {
          fMesh.count = c;
          fMesh.visible = c > 0;
          markRange(fMesh.instanceMatrix, c);
          markRange(fMesh.instanceColor, c);
          markRange(fMesh.geometry.getAttribute('aTreeBurn') as InstancedBufferAttribute | undefined, c);
        }
      }
    },
    [layout, treeActiveSlot, treeActiveTier, treeBurnStates]
  );

  const applyCellBurnToTrees = useCallback(
    (cellIdx: number) => {
      const treeIndices = layout.cellToTreeIndices.get(cellIdx);
      if (!treeIndices) return;

      const stage = fireRuntimeState.cellStage[cellIdx];
      const inten = fireRuntimeState.cellIntensity[cellIdx];
      const burnProg = fireRuntimeState.cellBurnProgress[cellIdx];
      const heat = fireRuntimeState.cellHeat[cellIdx];
      const ember = fireRuntimeState.cellEmberHeat[cellIdx];
      const cooling = fireRuntimeState.cellWaterCooling[cellIdx];
      const isFirebreak = fireRuntimeState.cellFirebreak[cellIdx] === 1;

      let burnedNeighbors = 0;
      let validNeighbors = 0;
      if (stage === 4 && !isFirebreak) {
        const col = cellIdx % GRID_SIZE;
        const row = Math.floor(cellIdx / GRID_SIZE);
        for (let dr = -1; dr <= 1; dr++) {
          const nr = row + dr;
          if (nr < 0 || nr >= GRID_SIZE) continue;
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nc = col + dc;
            if (nc < 0 || nc >= GRID_SIZE) continue;
            validNeighbors += 1;
            const nIdx = nr * GRID_SIZE + nc;
            if (
              fireRuntimeState.cellStage[nIdx] >= 3 ||
              fireRuntimeState.cellBurnProgress[nIdx] > 0.35
            ) {
              burnedNeighbors += 1;
            }
          }
        }
      }
      const neighborBurnRatio = validNeighbors > 0 ? burnedNeighbors / validNeighbors : 1;

      for (let i = 0; i < treeIndices.length; i++) {
        const tIdx = treeIndices[i];
        const archIdx = layout.treeArchetypeIndices[tIdx];
        const arch = TREE_ARCHETYPES[archIdx];
        if (!arch) continue;

        // Deterministic individual tree resilience & microenvironment variance
        const seedVar = 0.85 + ((tIdx * 17) % 30) / 100;
        const treeSurvival = ((Math.imul(tIdx + 1, 2654435761) >>> 24) & 255) / 255;
        let scorch = 0;
        let glow = 0;
        let charLoss = 0;

        if (isFirebreak) {
          charLoss = 2.0;
        } else if (stage === 1) {
          scorch = heat * 0.35;
        } else if (stage === 2) {
          scorch = Math.min(1, 0.32 + heat * 0.62);
        } else if (stage === 3) {
          const dampFactor = Math.max(0.25, 1 - cooling * 0.65);
          scorch = Math.min(1, 0.55 + burnProg * 0.45);
          glow = Math.min(1.2, inten * seedVar * dampFactor);
          charLoss = Math.min(0.88, burnProg * 0.82 * seedVar * dampFactor);
        } else if (stage === 4) {
          if (cooling > 0.35 && neighborBurnRatio < 0.72) {
            // Water-protected stand: mixed scorched edge & surviving green foliage
            if (treeSurvival < 0.38) {
              scorch = 0.12 + treeSurvival * 0.3;
              charLoss = 0;
            } else {
              scorch = 0.35 + treeSurvival * 0.42;
              charLoss = 0.08 + treeSurvival * 0.18;
            }
          } else if (neighborBurnRatio >= 0.72 && burnProg > 0.62) {
            // Deep central burn scar (mostly dead/charred, rare resilient tall bark survivors)
            scorch = 1.0;
            glow = ember * 0.44 * seedVar;
            charLoss = treeSurvival < 0.08 ? 0.48 : Math.min(0.96, 0.76 + treeSurvival * 0.2);
          } else if (neighborBurnRatio >= 0.4) {
            // Inner transitional ring: severe damage mixed with partial crowns
            if (treeSurvival < 0.14) {
              scorch = 0.25;
              charLoss = 0.04;
            } else {
              scorch = 0.72 + treeSurvival * 0.28;
              glow = ember * 0.24 * seedVar;
              charLoss = 0.32 + treeSurvival * 0.32;
            }
          } else {
            // Outer wildfire perimeter: patchy lightly scorched needles & green survivors
            if (treeSurvival < 0.32) {
              scorch = treeSurvival * 0.38;
              charLoss = 0;
            } else {
              scorch = 0.28 + treeSurvival * 0.48;
              charLoss = 0.06 + treeSurvival * 0.2;
            }
          }
        }

        treeBurnStates[tIdx * 3 + 0] = scorch;
        treeBurnStates[tIdx * 3 + 1] = glow;
        treeBurnStates[tIdx * 3 + 2] = charLoss;

        const rawTier = treeActiveTier[tIdx];
        if (rawTier === 0 || rawTier === 1 || rawTier === 2) {
          const tier: LODTier = rawTier;
          const slot = treeActiveSlot[tIdx];
          const archRefs = refs.current[arch];
          const wMesh = archRefs.wood[tier];
          const fMesh = archRefs.foliage[tier];
          if (wMesh) {
            const wAttr = wMesh.geometry.getAttribute('aTreeBurn') as InstancedBufferAttribute | undefined;
            if (wAttr) wAttr.setXYZ(slot, scorch, glow, charLoss);
          }
          if (fMesh) {
            const fAttr = fMesh.geometry.getAttribute('aTreeBurn') as InstancedBufferAttribute | undefined;
            if (fAttr) fAttr.setXYZ(slot, scorch, glow, charLoss);
          }
          dirtyMeshMask[archIdx * 3 + tier] = 1;
        }
      }
    },
    [dirtyMeshMask, layout, treeActiveSlot, treeActiveTier, treeBurnStates]
  );

  const flushDirtyBurnAttributes = useCallback(() => {
    for (let aIdx = 0; aIdx < TREE_ARCHETYPES.length; aIdx++) {
      const arch = TREE_ARCHETYPES[aIdx];
      const archRefs = refs.current[arch];
      for (const tier of [0, 1, 2] as const) {
        if (dirtyMeshMask[aIdx * 3 + tier] === 0) continue;
        dirtyMeshMask[aIdx * 3 + tier] = 0;
        const wAttr = archRefs.wood[tier]?.geometry.getAttribute('aTreeBurn') as
          | InstancedBufferAttribute
          | undefined;
        const fAttr = archRefs.foliage[tier]?.geometry.getAttribute('aTreeBurn') as
          | InstancedBufferAttribute
          | undefined;
        if (wAttr) wAttr.needsUpdate = true;
        if (fAttr) fAttr.needsUpdate = true;
      }
    }
  }, [dirtyMeshMask]);

  useFrame((_, delta) => {
    const store = useSimulationStore.getState();
    if (!store.isPaused) {
      sharedTimeUniform.value += Math.min(0.06, delta);
    }
    sharedWindUniform.value = Math.max(0, Math.min(1, store.params.windSpeed / 50));

    // 1. Handle simulation / scrub reset without rebuilding geometries, then repaint any active fire/firebreak state
    if (
      store.runEpoch !== lastEpochRef.current ||
      fireRuntimeState.resetCount !== lastResetCountRef.current
    ) {
      lastEpochRef.current = store.runEpoch;
      lastResetCountRef.current = fireRuntimeState.resetCount;
      treeBurnStates.fill(0);
      repackCursorRef.current = TREE_ARCHETYPES.length;
      dirtyMeshMask.fill(0);

      for (const arch of TREE_ARCHETYPES) {
        const archRefs = refs.current[arch];
        for (const tier of [0, 1, 2] as const) {
          const wAttr = archRefs.wood[tier]?.geometry.getAttribute('aTreeBurn') as
            | InstancedBufferAttribute
            | undefined;
          if (wAttr) {
            (wAttr.array as Float32Array).fill(0);
            wAttr.needsUpdate = true;
          }
          const fAttr = archRefs.foliage[tier]?.geometry.getAttribute('aTreeBurn') as
            | InstancedBufferAttribute
            | undefined;
          if (fAttr) {
            (fAttr.array as Float32Array).fill(0);
            fAttr.needsUpdate = true;
          }
        }
      }

      layout.cellToTreeIndices.forEach((_, cellIdx) => {
        if (
          fireRuntimeState.cellStage[cellIdx] > 0 ||
          fireRuntimeState.cellFirebreak[cellIdx] === 1
        ) {
          applyCellBurnToTrees(cellIdx);
        }
      });
      flushDirtyBurnAttributes();
      fireRuntimeState.dirtyTreeCells.clear();
      lastTreeVersion.current = fireRuntimeState.treeVisualVersion;
    }

    // 2. Apply incremental dirty-cell updates with realistic 5-tier post-fire ecological damage mosaic
    const dirtySet = fireRuntimeState.dirtyTreeCells;
    const hasIncrementalDiffs =
      lastTreeVersion.current !== fireRuntimeState.treeVisualVersion &&
      dirtySet.size > 0;

    if (hasIncrementalDiffs) {
      dirtyMeshMask.fill(0);
      dirtySet.forEach((cellIdx) => {
        applyCellBurnToTrees(cellIdx);
      });
      flushDirtyBurnAttributes();
      dirtySet.clear();
      lastTreeVersion.current = fireRuntimeState.treeVisualVersion;
    }

    const fraction = PRESET_FRACTIONS[qualityPreset];
    const { lod1, lod2 } = LOD_DISTANCES[qualityPreset];
    const lod1Sq = lod1 * lod1;
    const lod2Sq = lod2 * lod2;
    const camX = camera.position.x;
    const camZ = camera.position.z;

    // 3a. Initial staggered startup pack: 1 species archetype per frame (~2–4 ms/frame)
    if (initialPackIndexRef.current < TREE_ARCHETYPES.length) {
      const arch = TREE_ARCHETYPES[initialPackIndexRef.current];
      packArchetypeLODs(arch, camX, camZ, fraction, lod1Sq, lod2Sq);
      initialPackIndexRef.current += 1;
      if (initialPackIndexRef.current >= TREE_ARCHETYPES.length) {
        lastCamPos.current.copy(camera.position);
        lastPreset.current = qualityPreset;
        tryRevealTrees();
      }
      return;
    }

    // 3b. Distance-based LOD rebuild when camera moves > 16m or quality preset changes.
    //     Spread over frames (one archetype per frame, same camera snapshot) so a
    //     fast cinematic sweep never repacks all 32,000 trees inside one frame.
    if (repackCursorRef.current < TREE_ARCHETYPES.length) {
      const arch = TREE_ARCHETYPES[repackCursorRef.current];
      const list = layout.indicesByArchetype[arch];
      for (let i = 0; i < list.length; i++) treeActiveTier[list[i]] = -1;
      packArchetypeLODs(arch, repackCamRef.current.x, repackCamRef.current.z, fraction, lod1Sq, lod2Sq);
      repackCursorRef.current += 1;
      return;
    }

    const movedSq = lastCamPos.current.distanceToSquared(camera.position);
    if (movedSq < 256 && lastPreset.current === qualityPreset) {
      return;
    }

    lastCamPos.current.copy(camera.position);
    lastPreset.current = qualityPreset;
    repackCamRef.current.x = camX;
    repackCamRef.current.z = camZ;
    repackCursorRef.current = 0;
  });

  const castLod0Shadow = qualityPreset !== 'low';

  return (
    <group ref={groupRef} visible={false} name="forest-trees">
      {TREE_ARCHETYPES.map((arch) => {
        const cap = Math.max(1, layout.indicesByArchetype[arch].length);
        const set = geometries[arch];
        const tiers: Array<{
          tier: LODTier;
          wood: typeof set.lod0.wood;
          foliage: typeof set.lod0.foliage;
        }> = [
          { tier: 0, wood: set.lod0.wood, foliage: set.lod0.foliage },
          { tier: 1, wood: set.lod1.wood, foliage: set.lod1.foliage },
          { tier: 2, wood: set.lod2.wood, foliage: set.lod2.foliage },
        ];

        return (
          <group key={arch} name={`archetype-${arch}`}>
            {tiers.map(({ tier, wood, foliage }) => (
              <React.Fragment key={tier}>
                <instancedMesh
                  ref={(el) => {
                    refs.current[arch].wood[tier] = el;
                  }}
                  args={[wood, undefined, cap]}
                  material={woodMaterial}
                  castShadow={tier === 0 && castLod0Shadow}
                  receiveShadow={tier === 0 && castLod0Shadow}
                  frustumCulled={false}
                />
                <instancedMesh
                  ref={(el) => {
                    refs.current[arch].foliage[tier] = el;
                  }}
                  args={[foliage, undefined, cap]}
                  material={foliageMaterial}
                  castShadow={tier === 0 && castLod0Shadow}
                  receiveShadow={tier === 0 && castLod0Shadow}
                  frustumCulled={false}
                />
              </React.Fragment>
            ))}
          </group>
        );
      })}
    </group>
  );
};

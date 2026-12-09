'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Color,
  DoubleSide,
  FrontSide,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Vector2,
  Vector3,
} from 'three';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import type { QualityPreset } from '@/types';
import { getForestTextures } from './proceduralTextures';
import {
  getForestLayout,
  PRESET_FRACTIONS,
  type TreeInstanceRecord,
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
  if (!mesh.instanceColor) {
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
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const { camera } = useThree();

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
           varying vec3 vWoodLocal;
           float wHash(vec3 p) {
             p = fract(p * 0.3183099 + 0.1);
             p *= 17.0;
             return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
           }
           float wNoise(vec3 x) {
             vec3 i = floor(x);
             vec3 f = fract(x);
             f = f * f * (3.0 - 2.0 * f);
             return mix(
               mix(mix(wHash(i), wHash(i + vec3(1.0, 0.0, 0.0)), f.x),
                   mix(wHash(i + vec3(0.0, 1.0, 0.0)), wHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
               mix(mix(wHash(i + vec3(0.0, 0.0, 1.0)), wHash(i + vec3(1.0, 0.0, 1.0)), f.x),
                   mix(wHash(i + vec3(0.0, 1.0, 1.0)), wHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
               f.z);
           }`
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
             // Irregular glowing bark fissures (old sin() bands looked like candy stripes)
             float n = wNoise(vWoodLocal * vec3(9.0, 2.4, 9.0));
             float ridge = 1.0 - abs(n * 2.0 - 1.0);
             float cracks = pow(ridge, 6.0);
             float lowTrunk = 1.0 - smoothstep(1.2, 8.0, vWoodLocal.y) * 0.75;
             float flicker = 0.75 + 0.25 * sin(uTreeTime * 6.5 + n * 6.2831);
             totalEmissiveRadiance += vec3(1.0, 0.32, 0.04) * barkGlow * (0.04 + cracks * 0.95) * lowTrunk * flicker;
           }`
        );
    };
    woodMat.customProgramCacheKey = () => `forest-wood-${qualityPreset}-v7`;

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
           varying float vFoliageDist;`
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
           }`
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
           varying float vFoliageDist;`
        )
        .replace(
          '#include <alphatest_fragment>',
          `// Distance-aware alpha mipmap preservation reduces silhouette pixel shimmer on Low DPR=1
           float mipBoost = clamp(1.0 + vFoliageDist * 0.0014, 1.0, 1.48);
           float dynamicCutoff = alphaTest + vFoliageBurn.z * 0.48;
           if ( diffuseColor.a * mipBoost < dynamicCutoff ) discard;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float fScorch = clamp(vFoliageBurn.x, 0.0, 1.0);
           float fEmber = clamp(vFoliageBurn.y, 0.0, 1.0);
           float fChar = clamp(vFoliageBurn.z, 0.0, 1.0);
           vec3 dryAmber = vec3(0.38, 0.24, 0.06);
           vec3 smolderDark = vec3(0.11, 0.06, 0.03);
           vec3 charLeaf = vec3(0.035, 0.03, 0.028);
           diffuseColor.rgb = mix(diffuseColor.rgb, dryAmber, smoothstep(0.05, 0.65, fScorch) * 0.78);
           diffuseColor.rgb = mix(diffuseColor.rgb, smolderDark, smoothstep(0.08, 0.7, fEmber));
           diffuseColor.rgb = mix(diffuseColor.rgb, charLeaf, smoothstep(0.1, 0.88, fChar));`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           if (vFoliageBurn.y > 0.04) {
             float fPulse = 0.72 + 0.28 * sin(uTreeTime * 8.2 + vFoliageBurn.x * 11.0);
             float emberMask = smoothstep(0.25, 0.95, sin(vFoliageBurn.x * 19.0 + uTreeTime * 2.0) * 0.5 + 0.5);
             totalEmissiveRadiance += vec3(0.88, 0.22, 0.02) * vFoliageBurn.y * (0.14 + emberMask * 0.42) * fPulse;
           }`
        );
    };
    foliageMat.customProgramCacheKey = () => `forest-foliage-${qualityPreset}-v6`;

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

  // Per-tree continuous burn visual buffer indexed by tree.index [scorch, glow, charLoss]
  const treeBurnStates = useMemo(
    () => new Float32Array(layout.trees.length * 3),
    [layout.trees.length]
  );
  // Reverse O(1) lookup from tree.index -> current active LOD tier + slot
  const treeActiveTier = useMemo(
    () => new Int8Array(layout.trees.length).fill(-1),
    [layout.trees.length]
  );
  const treeActiveSlot = useMemo(
    () => new Uint16Array(layout.trees.length),
    [layout.trees.length]
  );

  const lastCamPos = useRef(new Vector3(99999, 99999, 99999));
  const lastPreset = useRef<QualityPreset | null>(null);
  const lastRepackTime = useRef(0);
  const lastCamFwd = useRef<[number, number]>([0, 0]);
  const lastLookingDown = useRef(false);
  const camDirScratch = useMemo(() => new Vector3(), []);
  const lastTreeVersion = useRef(-1);
  const lastEpochRef = useRef(-1);
  const lastResetSeqRef = useRef(-1);
  const whiteCol = useMemo(() => new Color(1, 1, 1), []);

  useEffect(() => {
    for (const arch of TREE_ARCHETYPES) {
      const cap = Math.max(1, layout.treesByArchetype[arch].length);
      const archRefs = refs.current[arch];
      for (const tier of [0, 1, 2] as const) {
        initInstanceBuffers(archRefs.wood[tier], cap);
        initInstanceBuffers(archRefs.foliage[tier], cap);
      }
    }
    lastCamPos.current.set(99999, 99999, 99999);
  }, [layout]);

  useEffect(() => {
    lastPreset.current = null;
  }, [qualityPreset]);

  useFrame((_, delta) => {
    const store = useSimulationStore.getState();
    if (!store.isPaused) {
      sharedTimeUniform.value += Math.min(0.06, delta);
    }
    sharedWindUniform.value = Math.max(0, Math.min(1, store.params.windSpeed / 50));

    // 1. Handle clean simulation Reset without rebuilding geometries
    // (also when the fire state is reset in place, e.g. intro replay / seek —
    // previously the trees stayed charred from the previous run)
    const epochChanged = store.runEpoch !== lastEpochRef.current;
    if (epochChanged || fireRuntimeState.resetSeq !== lastResetSeqRef.current) {
      lastEpochRef.current = store.runEpoch;
      lastResetSeqRef.current = fireRuntimeState.resetSeq;
      treeBurnStates.fill(0);
      lastCamPos.current.set(99999, 99999, 99999); // Force full clean LOD repack with zeroed burn
      lastRepackTime.current = 0;
      if (epochChanged) {
        fireRuntimeState.dirtyTreeCells.clear();
        lastTreeVersion.current = fireRuntimeState.treeVisualVersion;
      }
      // reset() already cleared stale dirty cells; any present now are fresh
      // post-reset changes (e.g. a scrub re-simulation) and must be applied.
    }

    // 2. Apply incremental dirty-cell updates in O(dirtyCells) instead of scanning all 11,500 trees
    const dirtySet = fireRuntimeState.dirtyTreeCells;
    const hasIncrementalDiffs =
      lastTreeVersion.current !== fireRuntimeState.treeVisualVersion &&
      dirtySet.size > 0;

    if (hasIncrementalDiffs) {
      const dirtyMeshes = new Set<{ arch: TreeArchetype; tier: LODTier }>();

      dirtySet.forEach((cellIdx) => {
        const treeIndices = layout.cellToTreeIndices.get(cellIdx);
        if (!treeIndices) return;

        const stage = fireRuntimeState.cellStage[cellIdx];
        const inten = fireRuntimeState.cellIntensity[cellIdx];
        const burnProg = fireRuntimeState.cellBurnProgress[cellIdx];
        const heat = fireRuntimeState.cellHeat[cellIdx];
        const ember = fireRuntimeState.cellEmberHeat[cellIdx];

        for (let i = 0; i < treeIndices.length; i++) {
          const tIdx = treeIndices[i];
          const tree = layout.trees[tIdx];
          if (!tree) continue;

          // Subtle organic variation across trees sharing a 20m cell
          const seedVar = 0.85 + ((tIdx * 17) % 30) / 100;
          let scorch = 0;
          let glow = 0;
          let charLoss = 0;

          if (fireRuntimeState.cellFirebreak[cellIdx] === 1) {
            // Trees cleared cleanly inside dug firebreak corridor
            charLoss = 2.0;
          } else if (stage === 1) {
            scorch = heat * 0.35;
          } else if (stage === 2) {
            scorch = Math.min(1, 0.35 + heat * 0.65);
          } else if (stage === 3) {
            scorch = 1.0;
            glow = Math.min(1.2, inten * seedVar);
            charLoss = Math.min(0.9, burnProg * 0.85 * seedVar);
          } else if (stage === 4) {
            scorch = 1.0;
            glow = ember * 0.48 * seedVar;
            // Retain ragged semi-charred crown differences so burned forest isn't uniform
            charLoss = Math.min(0.96, 0.72 + ((tIdx * 13) % 24) / 100);
          }

          treeBurnStates[tIdx * 3 + 0] = scorch;
          treeBurnStates[tIdx * 3 + 1] = glow;
          treeBurnStates[tIdx * 3 + 2] = charLoss;

          const rawTier = treeActiveTier[tIdx];
          if (rawTier === 0 || rawTier === 1 || rawTier === 2) {
            const tier: LODTier = rawTier;
            const slot = treeActiveSlot[tIdx];
            const archRefs = refs.current[tree.archetype];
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
            dirtyMeshes.add({ arch: tree.archetype, tier });
          }
        }
      });

      dirtyMeshes.forEach(({ arch, tier }) => {
        const wMesh = refs.current[arch].wood[tier];
        const fMesh = refs.current[arch].foliage[tier];
        const wAttr = wMesh?.geometry.getAttribute('aTreeBurn') as InstancedBufferAttribute | undefined;
        const fAttr = fMesh?.geometry.getAttribute('aTreeBurn') as InstancedBufferAttribute | undefined;
        if (wAttr) wAttr.needsUpdate = true;
        if (fAttr) fAttr.needsUpdate = true;
      });

      dirtySet.clear();
      lastTreeVersion.current = fireRuntimeState.treeVisualVersion;
    }

    // 3. LOD + view-cone repack.
    // PERF: a full repack touches every tree (~32k on High) and re-uploads the
    // instance buffers. Previously it ran EVERY frame while the camera moved and
    // drew every tree (incl. those behind the camera) -> ~3M triangles/frame.
    // Now it repacks only after >12m of travel or a >8° turn, at most ~5x/s,
    // and skips trees outside a generous horizontal view cone.
    camera.getWorldDirection(camDirScratch);
    const horizLen = Math.hypot(camDirScratch.x, camDirScratch.z);
    const lookingDown = horizLen < 0.45;
    const fwdX = lookingDown ? 0 : camDirScratch.x / horizLen;
    const fwdZ = lookingDown ? 0 : camDirScratch.z / horizLen;
    const turnDot = fwdX * lastCamFwd.current[0] + fwdZ * lastCamFwd.current[1];
    const turned = lookingDown !== lastLookingDown.current || turnDot < 0.99;

    const movedSq = lastCamPos.current.distanceToSquared(camera.position);
    const presetChanged = lastPreset.current !== qualityPreset;
    const now = performance.now();
    if (!presetChanged && ((movedSq < 144 && !turned) || now - lastRepackTime.current < 200)) {
      return;
    }
    lastRepackTime.current = now;
    lastCamFwd.current[0] = fwdX;
    lastCamFwd.current[1] = fwdZ;
    lastLookingDown.current = lookingDown;

    lastCamPos.current.copy(camera.position);
    lastPreset.current = qualityPreset;

    const fraction = PRESET_FRACTIONS[qualityPreset];
    const { lod1, lod2 } = LOD_DISTANCES[qualityPreset];
    const lod1Sq = lod1 * lod1;
    const lod2Sq = lod2 * lod2;

    const camX = camera.position.x;
    const camZ = camera.position.z;
    // Keep trees within ~78° of the view axis (screen half-width is ~42°),
    // plus everything close to the camera so turning never reveals holes.
    const coneCos = 0.2;
    const nearKeepSq = 45 * 45;

    treeActiveTier.fill(-1);

    for (const arch of TREE_ARCHETYPES) {
      const list: TreeInstanceRecord[] = layout.treesByArchetype[arch];
      const activeTotal = Math.floor(list.length * fraction);
      const archRefs = refs.current[arch];

      const counts: [number, number, number] = [0, 0, 0];

      for (let i = 0; i < activeTotal; i++) {
        const tree = list[i];
        const dx = tree.x - camX;
        const dz = tree.z - camZ;
        const d2 = dx * dx + dz * dz;
        if (!lookingDown && d2 > nearKeepSq && dx * fwdX + dz * fwdZ < coneCos * Math.sqrt(d2)) {
          continue;
        }

        const tier: LODTier = d2 < lod1Sq ? 0 : d2 < lod2Sq ? 1 : 2;
        const slot = counts[tier];
        counts[tier] += 1;

        treeActiveTier[tree.index] = tier;
        treeActiveSlot[tree.index] = slot;

        const isCleared = fireRuntimeState.cellFirebreak[tree.cellIndex] === 1;
        const b0 = isCleared ? 0 : treeBurnStates[tree.index * 3 + 0];
        const b1 = isCleared ? 0 : treeBurnStates[tree.index * 3 + 1];
        const b2 = isCleared ? 2.0 : treeBurnStates[tree.index * 3 + 2];

        const wMesh = archRefs.wood[tier];
        const fMesh = archRefs.foliage[tier];
        if (wMesh) {
          wMesh.setMatrixAt(slot, tree.matrix);
          wMesh.setColorAt(slot, whiteCol);
          const wAttr = wMesh.geometry.getAttribute('aTreeBurn') as InstancedBufferAttribute | undefined;
          if (wAttr) wAttr.setXYZ(slot, b0, b1, b2);
        }
        if (fMesh) {
          fMesh.setMatrixAt(slot, tree.matrix);
          fMesh.setColorAt(slot, tree.tint);
          const fAttr = fMesh.geometry.getAttribute('aTreeBurn') as InstancedBufferAttribute | undefined;
          if (fAttr) fAttr.setXYZ(slot, b0, b1, b2);
        }
      }

      for (const tier of [0, 1, 2] as const) {
        const c = counts[tier];
        const wMesh = archRefs.wood[tier];
        const fMesh = archRefs.foliage[tier];

        if (wMesh) {
          wMesh.count = c;
          wMesh.visible = c > 0;
          wMesh.instanceMatrix.needsUpdate = true;
          if (wMesh.instanceColor) wMesh.instanceColor.needsUpdate = true;
          const wAttr = wMesh.geometry.getAttribute('aTreeBurn') as InstancedBufferAttribute | undefined;
          if (wAttr) wAttr.needsUpdate = true;
        }
        if (fMesh) {
          fMesh.count = c;
          fMesh.visible = c > 0;
          fMesh.instanceMatrix.needsUpdate = true;
          if (fMesh.instanceColor) fMesh.instanceColor.needsUpdate = true;
          const fAttr = fMesh.geometry.getAttribute('aTreeBurn') as InstancedBufferAttribute | undefined;
          if (fAttr) fAttr.needsUpdate = true;
        }
      }
    }
  });

  const castLod0Shadow = qualityPreset !== 'low';

  return (
    <group name="forest-trees">
      {TREE_ARCHETYPES.map((arch) => {
        const cap = Math.max(1, layout.treesByArchetype[arch].length);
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
                  args={[wood, woodMaterial, cap]}
                  castShadow={tier === 0 && castLod0Shadow}
                  receiveShadow={tier === 0 && castLod0Shadow}
                  frustumCulled={false}
                />
                <instancedMesh
                  ref={(el) => {
                    refs.current[arch].foliage[tier] = el;
                  }}
                  args={[foliage, foliageMaterial, cap]}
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

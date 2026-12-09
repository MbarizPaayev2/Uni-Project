// ============================================================
// Procedural Botanical Tree Geometries & LOD Sets (Phase 5 Remediated)
// 5 Distinct Forest Species × 3 LOD Tiers (LOD0 / LOD1 / LOD2)
// Uses articulated forked trunks + branched skeletons + angled/arched
// alpha-cutout botanical foliage sprays (ZERO balloon SphereGeometry!).
// Preserves split `wood` & `foliage` BufferGeometries with vertex AO.
// ============================================================

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createSeededRng } from './terrainMath';

export type TreeArchetype =
  | 'tallPine'
  | 'spruce'
  | 'densePine'
  | 'broadleaf'
  | 'youngTree';

export const TREE_ARCHETYPES: readonly TreeArchetype[] = [
  'tallPine',
  'spruce',
  'densePine',
  'broadleaf',
  'youngTree',
];

export interface TreeLODPair {
  wood: BufferGeometry;
  foliage: BufferGeometry;
}

export interface TreeArchetypeLODSet {
  lod0: TreeLODPair;
  lod1: TreeLODPair;
  lod2: TreeLODPair;
}

// ─── Vertex Attribute Normalization ────────────────────────────
function paintVertexAO(
  geom: BufferGeometry,
  colorFn: (pos: Vector3, u: number, v: number) => Color
): BufferGeometry {
  // Compute smooth normals on indexed geometry BEFORE converting to non-indexed
  if (geom.index) {
    geom.computeVertexNormals();
  }
  const nonIndexed = geom.index ? geom.toNonIndexed() : geom.clone();
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }

  const posAttr = nonIndexed.getAttribute('position') as BufferAttribute;
  let uvAttr = nonIndexed.getAttribute('uv') as BufferAttribute | undefined;
  if (!uvAttr) {
    const uvArray = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      uvArray[i * 2] = posAttr.getX(i) * 0.25 + 0.5;
      uvArray[i * 2 + 1] = posAttr.getY(i) * 0.25;
    }
    uvAttr = new BufferAttribute(uvArray, 2);
    nonIndexed.setAttribute('uv', uvAttr);
  }

  const colors = new Float32Array(posAttr.count * 3);
  const vPos = new Vector3();

  for (let i = 0; i < posAttr.count; i++) {
    vPos.fromBufferAttribute(posAttr, i);
    const c = colorFn(vPos, uvAttr.getX(i), uvAttr.getY(i));
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  nonIndexed.setAttribute('color', new BufferAttribute(colors, 3));
  return nonIndexed;
}

function safeMerge(parts: BufferGeometry[]): BufferGeometry {
  if (parts.length === 1) return parts[0];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) {
    if (p !== merged) p.dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge procedural tree geometry parts');
  }
  return merged;
}

// ─── Organic Tapered Trunk + Flared Root Collar ────────────────
function buildOrganicTrunk(
  height: number,
  baseRadius: number,
  topRadius: number,
  radialSegments: number,
  heightSegments: number,
  leanX: number,
  leanZ: number,
  seed: number
): BufferGeometry {
  const rng = createSeededRng(seed);
  const geom = new CylinderGeometry(
    topRadius,
    baseRadius,
    height,
    radialSegments,
    heightSegments,
    false
  );
  geom.translate(0, height / 2 - 0.35, 0);

  const pos = geom.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (y + 0.35) / height));

    const rootFlare = t < 0.16 ? 1 + (1 - t / 0.16) * 0.48 : 1;
    const angle = Math.atan2(z, x);
    const buttress =
      t < 0.16 ? 1 + Math.sin(angle * 4 + seed) * 0.14 * (1 - t / 0.16) : 1;
    const bowX = Math.sin(t * Math.PI * 1.3) * leanX;
    const bowZ = Math.cos(t * Math.PI * 1.15) * leanZ - leanZ * (1 - t);
    const barkWobble = (rng() - 0.5) * 0.025 * baseRadius;

    pos.setXYZ(
      i,
      x * rootFlare * buttress + bowX + barkWobble,
      y,
      z * rootFlare * buttress + bowZ + barkWobble
    );
  }

  const darkRoot = new Color('#5a4638');
  const midBark = new Color('#866e59');
  const upperBark = new Color('#9e8166');

  return paintVertexAO(geom, (p) => {
    const t = Math.max(0, Math.min(1, p.y / height));
    const c = new Color();
    if (t < 0.25) {
      c.copy(darkRoot).lerp(midBark, t / 0.25);
    } else {
      c.copy(midBark).lerp(upperBark, (t - 0.25) / 0.75);
    }
    return c;
  });
}

function buildBranchSegment(
  start: Vector3,
  end: Vector3,
  rBottom: number,
  rTop: number,
  radialSegments: number
): BufferGeometry {
  const dir = new Vector3().subVectors(end, start);
  const len = dir.length();
  const geom = new CylinderGeometry(rTop, rBottom, len, radialSegments, 1, false);
  const mid = new Vector3().addVectors(start, end).multiplyScalar(0.5);
  const quat = new Quaternion().setFromUnitVectors(
    new Vector3(0, 1, 0),
    dir.normalize()
  );
  const mat = new Matrix4().compose(mid, quat, new Vector3(1, 1, 1));
  geom.applyMatrix4(mat);

  const cBase = new Color('#7b6654');
  return paintVertexAO(geom, () => cBase);
}

/**
 * Builds an arched, cambered 3D foliage spray frond card mapped into the botanical atlas:
 * - atlasKind 'conifer' uses UV.v ∈ [0.52..0.98] (pine/spruce needle spray)
 * - atlasKind 'broadleaf' uses UV.v ∈ [0.04..0.48] (serrated oak leaf spray)
 */
function buildFoliageSprayCard(
  origin: Vector3,
  dir: Vector3,
  length: number,
  width: number,
  archDrop: number,
  rollAngle: number,
  atlasKind: 'conifer' | 'broadleaf',
  innerColor: Color,
  outerColor: Color
): BufferGeometry {
  const geom = new BufferGeometry();
  const hw = width * 0.5;
  const vMin = atlasKind === 'conifer' ? 0.52 : 0.04;
  const vMax = atlasKind === 'conifer' ? 0.98 : 0.48;
  const vMid = (vMin + vMax) * 0.5;

  // 6 vertices forming a cambered 2-segment arched spray (drapes naturally!)
  // Row 0: stem base (-hw, 0, 0), (+hw, 0, 0)
  // Row 1: mid arch   (-hw * 1.15, archDrop * 0.25, length * 0.52), ...
  // Row 2: outer tip  (-hw * 0.78, -archDrop, length), (+hw * 0.78, -archDrop, length)
  const positions = new Float32Array([
    -hw, 0, 0,
    hw, 0, 0,
    -hw * 1.16, archDrop * 0.24, length * 0.52,
    hw * 1.16, archDrop * 0.24, length * 0.52,
    -hw * 0.82, -archDrop, length,
    hw * 0.82, -archDrop, length,
  ]);

  const uvs = new Float32Array([
    0.04, vMin,
    0.96, vMin,
    0.02, vMid,
    0.98, vMid,
    0.06, vMax,
    0.94, vMax,
  ]);

  const colors = new Float32Array(6 * 3);
  const cMid = new Color().copy(innerColor).lerp(outerColor, 0.58);
  const cArr = [innerColor, innerColor, cMid, cMid, outerColor, outerColor];
  for (let i = 0; i < 6; i++) {
    colors[i * 3] = cArr[i].r;
    colors[i * 3 + 1] = cArr[i].g;
    colors[i * 3 + 2] = cArr[i].b;
  }

  const indices = [
    0, 1, 2,
    1, 3, 2,
    2, 3, 4,
    3, 5, 4,
  ];

  geom.setAttribute('position', new BufferAttribute(positions, 3));
  geom.setAttribute('uv', new BufferAttribute(uvs, 2));
  geom.setAttribute('color', new BufferAttribute(colors, 3));
  geom.setIndex(indices);

  // Align local +Z along desired outward spray direction + roll tilt
  const forward = dir.clone().normalize();
  const baseQuat = new Quaternion().setFromUnitVectors(
    new Vector3(0, 0, 1),
    forward
  );
  const rollQuat = new Quaternion().setFromAxisAngle(forward, rollAngle);
  baseQuat.premultiply(rollQuat);

  const xform = new Matrix4().compose(origin, baseQuat, new Vector3(1, 1, 1));
  geom.applyMatrix4(xform);
  geom.computeVertexNormals();
  return geom.toNonIndexed();
}

/**
 * Builds a crossed 3D botanical tuft at a branch endpoint (intersecting arched spray cards
 * tilted asymmetrically so NO view angle reads flat and NO sphere balloon appears!).
 */
function buildBotanicalBranchTuft(
  center: Vector3,
  radius: number,
  cardCount: number,
  atlasKind: 'conifer' | 'broadleaf',
  innerColor: Color,
  outerColor: Color,
  rng: () => number
): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < cardCount; i++) {
    const yaw = (i / cardCount) * Math.PI * 2 + (rng() - 0.5) * 0.55;
    const pitch = (rng() - 0.28) * 0.85;
    const dir = new Vector3(
      Math.cos(yaw) * Math.cos(pitch),
      Math.sin(pitch) + 0.12,
      Math.sin(yaw) * Math.cos(pitch)
    ).normalize();
    const startOffset = dir.clone().multiplyScalar(-radius * 0.28);
    const roll = (rng() - 0.5) * 1.15;
    const cardLen = radius * (1.15 + rng() * 0.45);
    const cardW = radius * (0.95 + rng() * 0.35);

    parts.push(
      buildFoliageSprayCard(
        center.clone().add(startOffset),
        dir,
        cardLen,
        cardW,
        radius * 0.28,
        roll,
        atlasKind,
        innerColor,
        outerColor
      )
    );
  }
  return safeMerge(parts);
}

/**
 * Builds a whorl of outward-radiating conifer bough sprays around trunk height Y.
 */
function buildConiferSprayWhorl(
  centerY: number,
  frondCount: number,
  length: number,
  width: number,
  droopPitch: number,
  archDrop: number,
  innerColor: Color,
  outerColor: Color,
  rng: () => number
): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const phase = rng() * Math.PI * 2;
  for (let i = 0; i < frondCount; i++) {
    const a = (i / frondCount) * Math.PI * 2 + phase + (rng() - 0.5) * 0.28;
    const p = droopPitch + (rng() - 0.5) * 0.16;
    const dir = new Vector3(
      Math.cos(a) * Math.cos(p),
      Math.sin(p),
      Math.sin(a) * Math.cos(p)
    ).normalize();

    const origin = new Vector3(
      Math.cos(a) * 0.14,
      centerY + (rng() - 0.5) * 0.35,
      Math.sin(a) * 0.14
    );

    parts.push(
      buildFoliageSprayCard(
        origin,
        dir,
        length * (0.85 + rng() * 0.3),
        width * (0.88 + rng() * 0.25),
        archDrop,
        (rng() - 0.5) * 0.52,
        'conifer',
        innerColor,
        outerColor
      )
    );
  }
  return safeMerge(parts);
}

// ─── 1. Tall Caucasian Pine (Bare lower trunk, asymmetrical upper branches + jagged sprays) ──
function buildTallPine(seed: number, lod: 0 | 1 | 2): TreeLODPair {
  const rng = createSeededRng(seed);
  const height = 19.5;
  const radial = lod === 0 ? 7 : lod === 1 ? 5 : 4;

  const woodParts: BufferGeometry[] = [
    buildOrganicTrunk(
      height,
      0.46,
      0.08,
      radial,
      lod === 0 ? 6 : 3,
      0.46,
      -0.24,
      seed
    ),
  ];

  const innerCol = new Color('#21361c');
  const outerCol = new Color('#5c783b');
  const foliageParts: BufferGeometry[] = [];

  const limbCount = lod === 0 ? 7 : lod === 1 ? 5 : 3;
  for (let i = 0; i < limbCount; i++) {
    const a = (i / limbCount) * Math.PI * 2 + rng() * 0.65;
    const startY = 10.8 + (i / Math.max(1, limbCount - 1)) * 6.4;
    const reach = 2.4 + rng() * 1.8;
    const endY = startY + 0.75 + rng() * 1.1;
    const start = new Vector3(0.08, startY, 0);
    const tip = new Vector3(Math.cos(a) * reach, endY, Math.sin(a) * reach);

    if (lod <= 1) {
      woodParts.push(buildBranchSegment(start, tip, 0.12, 0.04, 4));
      if (lod === 0 && i % 2 === 0) {
        const fork = tip
          .clone()
          .add(new Vector3(Math.cos(a + 0.6) * 1.1, 0.55, Math.sin(a + 0.6) * 1.1));
        woodParts.push(buildBranchSegment(tip.clone().lerp(start, 0.35), fork, 0.06, 0.02, 3));
      }
    }

    const cardsPerTuft = lod === 0 ? 5 : lod === 1 ? 3 : 2;
    foliageParts.push(
      buildBotanicalBranchTuft(
        tip,
        2.1 + rng() * 0.65,
        cardsPerTuft,
        'conifer',
        innerCol,
        outerCol,
        rng
      )
    );
  }

  // Crown apex needle fans (broken asymmetrical flat-topped pine crown)
  foliageParts.push(
    buildBotanicalBranchTuft(
      new Vector3(0.25, 18.7, -0.15),
      2.45,
      lod === 0 ? 6 : 3,
      'conifer',
      innerCol,
      outerCol,
      rng
    )
  );

  return {
    wood: safeMerge(woodParts),
    foliage: safeMerge(foliageParts),
  };
}

// ─── 2. Alpine Spruce (Overlapping descending feathered needle spray whorls) ──
function buildSpruce(seed: number, lod: 0 | 1 | 2): TreeLODPair {
  const rng = createSeededRng(seed);
  const height = 17.8;
  const radial = lod === 0 ? 7 : lod === 1 ? 5 : 4;

  const woodParts: BufferGeometry[] = [
    buildOrganicTrunk(height, 0.38, 0.05, radial, lod === 0 ? 5 : 2, 0.14, 0.16, seed),
  ];

  const innerCol = new Color('#1d321c');
  const outerCol = new Color('#4c6b36');
  const foliageParts: BufferGeometry[] = [];

  const tierCount = lod === 0 ? 9 : lod === 1 ? 6 : 3;
  for (let i = 0; i < tierCount; i++) {
    const t = i / Math.max(1, tierCount - 1);
    const y = 3.0 + t * 13.5;
    const frondLen = (1 - t * 0.72) * 4.2 + 0.75;
    const frondWidth = frondLen * 0.68;
    const frondsInWhorl = lod === 0 ? (t > 0.7 ? 5 : 7) : lod === 1 ? 5 : 3;

    foliageParts.push(
      buildConiferSprayWhorl(
        y,
        frondsInWhorl,
        frondLen,
        frondWidth,
        -0.18 + t * 0.34,
        0.52 * (1 - t * 0.45),
        innerCol,
        outerCol,
        rng
      )
    );

    // Subtle interior horizontal twig structure at lower tiers in LOD0
    if (lod === 0 && i % 2 === 0 && i < tierCount - 2) {
      for (let b = 0; b < 3; b++) {
        const a = (b / 3) * Math.PI * 2 + i * 0.9;
        woodParts.push(
          buildBranchSegment(
            new Vector3(0, y, 0),
            new Vector3(Math.cos(a) * frondLen * 0.55, y - 0.35, Math.sin(a) * frondLen * 0.55),
            0.07,
            0.02,
            3
          )
        );
      }
    }
  }

  // Feathered narrow apical shoot sprays
  foliageParts.push(
    buildBotanicalBranchTuft(
      new Vector3(0, 17.2, 0),
      1.35,
      lod === 0 ? 4 : 2,
      'conifer',
      innerCol,
      outerCol,
      rng
    )
  );

  return {
    wood: safeMerge(woodParts),
    foliage: safeMerge(foliageParts),
  };
}

// ─── 3. Dense Mid-Height Mountain Pine (Crooked trunk + multi-branch jagged crown) ──
function buildDensePine(seed: number, lod: 0 | 1 | 2): TreeLODPair {
  const rng = createSeededRng(seed);
  const height = 13.8;
  const radial = lod === 0 ? 6 : 4;

  const woodParts: BufferGeometry[] = [
    buildOrganicTrunk(height, 0.38, 0.08, radial, lod === 0 ? 5 : 2, -0.36, 0.28, seed),
  ];

  const innerCol = new Color('#24381d');
  const outerCol = new Color('#627e3e');
  const foliageParts: BufferGeometry[] = [];

  const armCount = lod === 0 ? 6 : lod === 1 ? 4 : 3;
  for (let i = 0; i < armCount; i++) {
    const a = (i / armCount) * Math.PI * 2 + rng() * 0.7;
    const sy = 5.6 + (i / Math.max(1, armCount - 1)) * 5.6;
    const reach = 2.0 + rng() * 1.4;
    const tip = new Vector3(Math.cos(a) * reach, sy + 1.15, Math.sin(a) * reach);
    if (lod <= 1) {
      woodParts.push(buildBranchSegment(new Vector3(0, sy, 0), tip, 0.11, 0.035, 4));
    }
    foliageParts.push(
      buildBotanicalBranchTuft(
        tip,
        2.0 + rng() * 0.55,
        lod === 0 ? 5 : lod === 1 ? 3 : 2,
        'conifer',
        innerCol,
        outerCol,
        rng
      )
    );
  }

  // Mid whorl + asymmetrical peak tuft
  if (lod <= 1) {
    foliageParts.push(
      buildConiferSprayWhorl(8.6, lod === 0 ? 6 : 4, 3.2, 2.1, -0.05, 0.4, innerCol, outerCol, rng)
    );
  }
  foliageParts.push(
    buildBotanicalBranchTuft(
      new Vector3(-0.2, 13.1, 0.2),
      2.2,
      lod === 0 ? 5 : 3,
      'conifer',
      innerCol,
      outerCol,
      rng
    )
  );

  return {
    wood: safeMerge(woodParts),
    foliage: safeMerge(foliageParts),
  };
}

// ─── 4. Caucasus Oak / Broadleaf (Forked wood skeleton + crossed oak leaf-spray cards) ──
function buildBroadleaf(seed: number, lod: 0 | 1 | 2): TreeLODPair {
  const rng = createSeededRng(seed);
  const trunkHeight = 7.4;
  const radial = lod === 0 ? 7 : lod === 1 ? 5 : 4;

  const woodParts: BufferGeometry[] = [
    buildOrganicTrunk(trunkHeight, 0.5, 0.22, radial, lod === 0 ? 5 : 3, 0.3, -0.2, seed),
  ];

  const innerCol = new Color('#2e421e');
  const outerCol = new Color('#778a40');
  const foliageParts: BufferGeometry[] = [];
  const limbCount = lod === 0 ? 6 : lod === 1 ? 4 : 3;

  for (let i = 0; i < limbCount; i++) {
    const a = (i / limbCount) * Math.PI * 2 + rng() * 0.5;
    const spread = 2.6 + rng() * 1.75;
    const topY = trunkHeight + 1.8 + rng() * 2.2;
    const start = new Vector3(0, trunkHeight * 0.68 + (i % 2) * 0.65, 0);
    const end = new Vector3(Math.cos(a) * spread, topY, Math.sin(a) * spread);

    if (lod <= 1) {
      woodParts.push(buildBranchSegment(start, end, 0.17, 0.06, 4));
      if (lod === 0) {
        const subEnd = end
          .clone()
          .add(new Vector3(Math.cos(a + 0.7) * 1.35, 0.85, Math.sin(a + 0.7) * 1.35));
        woodParts.push(buildBranchSegment(end.clone().lerp(start, 0.3), subEnd, 0.08, 0.03, 3));
      }
    }

    foliageParts.push(
      buildBotanicalBranchTuft(
        end,
        2.55 + rng() * 0.75,
        lod === 0 ? 5 : lod === 1 ? 4 : 2,
        'broadleaf',
        innerCol,
        outerCol,
        rng
      )
    );
  }

  // Crown summit oak sprays
  foliageParts.push(
    buildBotanicalBranchTuft(
      new Vector3(0, trunkHeight + 4.1, 0),
      2.9,
      lod === 0 ? 6 : lod === 1 ? 4 : 3,
      'broadleaf',
      innerCol,
      outerCol,
      rng
    )
  );

  return {
    wood: safeMerge(woodParts),
    foliage: safeMerge(foliageParts),
  };
}

// ─── 5. Young Sapling / Woodland Understory Pine ────────────────
function buildYoungTree(seed: number, lod: 0 | 1 | 2): TreeLODPair {
  const rng = createSeededRng(seed);
  const height = 8.4;
  const radial = lod === 0 ? 5 : 4;

  const wood = buildOrganicTrunk(height, 0.21, 0.045, radial, 3, 0.18, 0.12, seed);
  const innerCol = new Color('#273e20');
  const outerCol = new Color('#648341');

  const foliageParts: BufferGeometry[] = [
    buildConiferSprayWhorl(3.4, lod === 0 ? 5 : 3, 2.35, 1.65, -0.08, 0.36, innerCol, outerCol, rng),
    buildConiferSprayWhorl(5.4, lod === 0 ? 5 : 3, 1.85, 1.35, 0.06, 0.26, innerCol, outerCol, rng),
    buildBotanicalBranchTuft(
      new Vector3(0, 7.6, 0),
      1.35,
      lod === 0 ? 4 : 2,
      'conifer',
      innerCol,
      outerCol,
      rng
    ),
  ];

  return {
    wood,
    foliage: safeMerge(foliageParts),
  };
}

let cachedGeometries: Record<TreeArchetype, TreeArchetypeLODSet> | null = null;

export function hasTreeArchetypeGeometriesCached(): boolean {
  return cachedGeometries !== null;
}

function nextFrameYield(): Promise<void> {
  if (typeof requestAnimationFrame === 'undefined') return Promise.resolve();
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

/**
 * Builds the 5 botanical tree species × 3 LOD geometries incrementally
 * (one species per animation frame) to prevent main-thread startup stalls.
 */
export async function buildTreeArchetypeGeometriesIncremental(): Promise<
  Record<TreeArchetype, TreeArchetypeLODSet>
> {
  if (cachedGeometries) return cachedGeometries;

  const tallPine = { lod0: buildTallPine(101, 0), lod1: buildTallPine(101, 1), lod2: buildTallPine(101, 2) };
  await nextFrameYield();
  const spruce = { lod0: buildSpruce(202, 0), lod1: buildSpruce(202, 1), lod2: buildSpruce(202, 2) };
  await nextFrameYield();
  const densePine = { lod0: buildDensePine(303, 0), lod1: buildDensePine(303, 1), lod2: buildDensePine(303, 2) };
  await nextFrameYield();
  const broadleaf = { lod0: buildBroadleaf(404, 0), lod1: buildBroadleaf(404, 1), lod2: buildBroadleaf(404, 2) };
  await nextFrameYield();
  const youngTree = { lod0: buildYoungTree(505, 0), lod1: buildYoungTree(505, 1), lod2: buildYoungTree(505, 2) };

  cachedGeometries = { tallPine, spruce, densePine, broadleaf, youngTree };
  return cachedGeometries;
}

export function getTreeArchetypeGeometries(): Record<
  TreeArchetype,
  TreeArchetypeLODSet
> {
  if (cachedGeometries) return cachedGeometries;

  cachedGeometries = {
    tallPine: {
      lod0: buildTallPine(101, 0),
      lod1: buildTallPine(101, 1),
      lod2: buildTallPine(101, 2),
    },
    spruce: {
      lod0: buildSpruce(202, 0),
      lod1: buildSpruce(202, 1),
      lod2: buildSpruce(202, 2),
    },
    densePine: {
      lod0: buildDensePine(303, 0),
      lod1: buildDensePine(303, 1),
      lod2: buildDensePine(303, 2),
    },
    broadleaf: {
      lod0: buildBroadleaf(404, 0),
      lod1: buildBroadleaf(404, 1),
      lod2: buildBroadleaf(404, 2),
    },
    youngTree: {
      lod0: buildYoungTree(505, 0),
      lod1: buildYoungTree(505, 1),
      lod2: buildYoungTree(505, 2),
    },
  };

  return cachedGeometries;
}

export function disposeTreeArchetypeGeometries(): void {
  if (!cachedGeometries) return;
  for (const arch of TREE_ARCHETYPES) {
    const set = cachedGeometries[arch];
    for (const tier of [set.lod0, set.lod1, set.lod2]) {
      tier.wood.dispose();
      tier.foliage.dispose();
    }
  }
  cachedGeometries = null;
}

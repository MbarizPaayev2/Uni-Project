'use client';

/**
 * Dense, wind-swayed ground grass that follows the camera.
 *
 * A fixed grid of grass clumps (one draw call, instanced) is wrapped around
 * the camera in the vertex shader, so every clump maps to a stable world
 * cell and the grass never "swims" as the camera moves. Each clump sits
 * exactly on the rendered terrain triangles (heights are read from the same
 * vertex grid the terrain mesh uses) and is thinned out where the ground
 * colour says forest duff / scree, removed on the road, river, camp gear,
 * station pad, firebreaks, and charred by the live burn map.
 */

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  SRGBColorSpace,
  RGBAFormat,
  Vector2,
  Vector3,
  type Texture,
} from 'three';
import type { QualityPreset } from '@/types';
import { TERRAIN_SKIRT_SIZE, WORLD_SIZE_METERS } from '@/lib/worldGrid';
import { compileObjectAsync } from './asyncShaderCompile';
import { RIVER_GLSL } from './riverMath';
import { STATION_POS, sampleTerrainHeight } from './terrainMath';
import { createRoadCurve } from '@/r3f/cinematic/vehicleGround';
import { cinematicGroundBurn } from '@/r3f/cinematic/cinematicGroundBurn';
import { EMBER_LANDING_POS } from '@/r3f/cinematic/timeline';

interface GrassLod {
  /** clump grid spacing (m) */
  cell: number;
  /** visible radius around the camera (m) */
  radius: number;
  blades: number;
}

const GRASS_LOD: Record<QualityPreset, GrassLod> = {
  high: { cell: 0.42, radius: 36, blades: 14 },
  medium: { cell: 0.5, radius: 30, blades: 12 },
  low: { cell: 0.5, radius: 20, blades: 10 },
};

/** Picnic gear / landmarks the grass must not grow through: x, z, radius. */
const GRASS_EXCLUDE_CIRCLES: Array<[number, number, number]> = [
  [7.6, 95.6, 1.15], // campfire stone ring
  [6.22, 96.15, 0.55], // grill legs
  [0.4, 98.9, 1.95], // tent floor
  [STATION_POS[0], STATION_POS[1], 41], // mountain rescue base terrace
];

/** Picnic blanket footprint: centre x, z, half extents. */
const BLANKET_RECT: [number, number, number, number] = [4.72, 97.45, 1.25, 1.0];

/** Centre line of the dirt road (the drawn curve, not just its control points). */
const ROAD_SPINE: Array<[number, number]> = createRoadCurve()
  .getSpacedPoints(12)
  .map((p) => [p.x, p.z]);

function buildClumpGeometry(blades: number): BufferGeometry {
  // Deterministic pseudo-random so every reload builds the same clump.
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const along: number[] = [];
  const indices: number[] = [];

  // Linear multipliers applied to the ground colour under each clump:
  // root ≈ the soil it grows from, tips lighter and greener / straw-dry.
  const base = new Color().setRGB(1.05, 1.1, 0.95);
  const midLive = new Color().setRGB(1.5, 1.75, 1.15);
  const tipLive = new Color().setRGB(2.0, 2.4, 1.3);
  const tipDry = new Color().setRGB(2.35, 2.15, 1.25);
  const midDry = new Color().setRGB(1.5, 1.45, 1.0);
  const tmp = new Color();

  // Blade cross-section rows: t along blade, relative half width
  const rows: Array<[number, number]> = [
    [0.0, 1.0],
    [0.38, 0.86],
    [0.72, 0.55],
  ];

  for (let b = 0; b < blades; b++) {
    const ang = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * 0.26;
    const ox = Math.cos(ang) * r;
    const oz = Math.sin(ang) * r;
    const height = 0.11 + rnd() * 0.25;
    const halfW = 0.011 + rnd() * 0.014;
    const facing = rnd() * Math.PI * 2;
    const fx = Math.cos(facing);
    const fz = Math.sin(facing);
    // blade width axis is perpendicular to the lean direction
    const wx = -fz;
    const wz = fx;
    const lean = 0.08 + rnd() * 0.22;
    const dry = rnd() < 0.22;
    const tip = dry ? tipDry : tipLive;
    const mid = dry ? midDry : midLive;

    const start = positions.length / 3;
    const pushVert = (t: number, side: number, w: number) => {
      const bend = lean * t * t * height;
      const x = ox + fx * bend + wx * side * w;
      const z = oz + fz * bend + wz * side * w;
      positions.push(x, t * height, z);
      // Mostly-up normals: grass reads as a soft lit mass instead of
      // dark flat cards when seen edge-on or from behind.
      normals.push(fx * 0.25, 1, fz * 0.25);
      if (t < 0.5) tmp.copy(base).lerp(mid, t / 0.5);
      else tmp.copy(mid).lerp(tip, (t - 0.5) / 0.5);
      colors.push(tmp.r, tmp.g, tmp.b);
      along.push(t);
    };

    for (const [t, wRel] of rows) {
      pushVert(t, -1, halfW * wRel);
      pushVert(t, 1, halfW * wRel);
    }
    pushVert(1, 0, 0);

    // quads between rows + tip triangle
    for (let k = 0; k < rows.length - 1; k++) {
      const a = start + k * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const last = start + (rows.length - 1) * 2;
    indices.push(last, last + 1, last + 2);
  }

  const geom = new BufferGeometry();
  geom.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  const nArr = new Float32Array(normals);
  for (let i = 0; i < nArr.length; i += 3) {
    const l = Math.hypot(nArr[i], nArr[i + 1], nArr[i + 2]) || 1;
    nArr[i] /= l;
    nArr[i + 1] /= l;
    nArr[i + 2] /= l;
  }
  geom.setAttribute('normal', new BufferAttribute(nArr, 3));
  geom.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geom.setAttribute('aAlong', new BufferAttribute(new Float32Array(along), 1));
  geom.setIndex(indices);
  return geom;
}

/**
 * Packs the terrain mesh's own vertex heights (R) and a grass-friendliness
 * weight derived from its vertex colour (G) into a float texture whose texel
 * (kx, kz) is terrain vertex kz * (segs + 1) + kx.
 */
function buildTerrainDataTextures(
  terrain: BufferGeometry,
  segs: number
): { data: DataTexture; color: DataTexture } {
  const pos = terrain.getAttribute('position') as BufferAttribute;
  const col = terrain.getAttribute('color') as BufferAttribute | undefined;
  const n = segs + 1;
  const data = new Float32Array(n * n * 4);
  const colorData = new Float32Array(n * n * 4);
  for (let i = 0; i < pos.count && i < n * n; i++) {
    data[i * 4] = pos.getY(i);
    if (col) {
      colorData[i * 4] = col.getX(i);
      colorData[i * 4 + 1] = col.getY(i);
      colorData[i * 4 + 2] = col.getZ(i);
    }
    let grassy = 1;
    if (col) {
      const r = col.getX(i);
      const g = col.getY(i);
      const b = col.getZ(i);
      const sum = r + g + b || 1;
      const greenShare = g / sum;
      // clearing grass / valley moss ≈ 0.42+, forest duff & scree ≈ 0.34
      const t = Math.min(1, Math.max(0, (greenShare - 0.365) / 0.05));
      grassy = t * t * (3 - 2 * t);
    }
    data[i * 4 + 1] = grassy;
  }
  const make = (arr: Float32Array<ArrayBuffer>) => {
    const tex = new DataTexture(arr, n, n, RGBAFormat, FloatType);
    tex.magFilter = NearestFilter;
    tex.minFilter = NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  };
  return { data: make(data), color: make(colorData) };
}

/** Average linear colour of the ground albedo texture (the terrain multiplies it in). */
function averageTextureColor(tex: Texture | null | undefined): Color {
  const out = new Color(0.55, 0.55, 0.55);
  const img = tex?.image as CanvasImageSource | undefined;
  if (!img || typeof document === 'undefined') return out;
  try {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    const ctx = c.getContext('2d');
    if (!ctx) return out;
    ctx.drawImage(img, 0, 0, 8, 8);
    const px = ctx.getImageData(0, 0, 8, 8).data;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < px.length; i += 4) {
      r += px[i];
      g += px[i + 1];
      b += px[i + 2];
    }
    const cnt = px.length / 4;
    out.setRGB(r / cnt / 255, g / cnt / 255, b / cnt / 255, SRGBColorSpace);
  } catch {
    /* keep neutral fallback */
  }
  return out;
}

interface ForestGrassProps {
  terrainGeometry: BufferGeometry;
  segments: number;
  qualityPreset: QualityPreset;
  burnTexture: Texture;
  scenarioOverlayTexture: Texture;
  groundMap: Texture | null;
}

export const ForestGrass: React.FC<ForestGrassProps> = ({
  terrainGeometry,
  segments,
  qualityPreset,
  burnTexture,
  scenarioOverlayTexture,
  groundMap,
}) => {
  const { gl, camera, scene } = useThree();
  const meshRef = useRef<Mesh | null>(null);
  const readyRef = useRef(false);
  const lod = GRASS_LOD[qualityPreset];
  const gridN = Math.ceil((lod.radius * 2) / lod.cell);

  const terrainTex = useMemo(
    () => buildTerrainDataTextures(terrainGeometry, segments),
    [terrainGeometry, segments]
  );
  const groundAvg = useMemo(() => averageTextureColor(groundMap), [groundMap]);

  const geometry = useMemo(() => {
    const clump = buildClumpGeometry(lod.blades);
    const geom = new InstancedBufferGeometry();
    geom.index = clump.index;
    for (const name of Object.keys(clump.attributes)) {
      geom.setAttribute(name, clump.getAttribute(name));
    }
    const cells = new Float32Array(gridN * gridN * 2);
    for (let z = 0; z < gridN; z++) {
      for (let x = 0; x < gridN; x++) {
        const i = (z * gridN + x) * 2;
        cells[i] = x;
        cells[i + 1] = z;
      }
    }
    geom.setAttribute('aCell', new InstancedBufferAttribute(cells, 2));
    geom.instanceCount = gridN * gridN;
    return geom;
  }, [lod.blades, gridN]);

  const uniforms = useMemo(
    () => ({
      uCamCell: { value: new Vector2() },
      uCamPos: { value: new Vector3() },
      uCellSize: { value: lod.cell },
      uGridN: { value: gridN },
      uRadius: { value: lod.radius },
      uTerrainData: { value: terrainTex.data as Texture },
      uTerrainColor: { value: terrainTex.color as Texture },
      uGroundAvg: { value: groundAvg },
      uTerrainSegs: { value: segments },
      uTerrainHalf: { value: TERRAIN_SKIRT_SIZE * 0.5 },
      uTerrainStep: { value: TERRAIN_SKIRT_SIZE / segments },
      uBurnMap: { value: burnTexture },
      uScenarioMap: { value: scenarioOverlayTexture },
      uWorldHalf: { value: WORLD_SIZE_METERS * 0.5 },
      uExclude: {
        value: GRASS_EXCLUDE_CIRCLES.map(([x, z, r]) => new Vector3(x, z, r)),
      },
      uBlanket: { value: BLANKET_RECT.slice() },
      uRoad: { value: ROAD_SPINE.map(([x, z]) => new Vector2(x, z)) },
      uTime: { value: 0 },
      // opening film: wildfire scorch footprint + grass-fire burned ring
      uCineChar: { value: 0 },
      uGrassFire: { value: new Vector3(EMBER_LANDING_POS[0], EMBER_LANDING_POS[2], 0) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lod.cell, lod.radius, gridN, segments, terrainTex, groundAvg, burnTexture, scenarioOverlayTexture]
  );

  const material = useMemo(() => {
    const mat = new MeshStandardMaterial({
      vertexColors: true,
      side: DoubleSide,
      roughness: 0.92,
      metalness: 0,
    });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute vec2 aCell;
           attribute float aAlong;
           uniform vec2 uCamCell;
           uniform vec3 uCamPos;
           uniform float uCellSize;
           uniform float uGridN;
           uniform float uRadius;
           uniform sampler2D uTerrainData;
           uniform sampler2D uTerrainColor;
           uniform vec3 uGroundAvg;
           uniform float uTerrainSegs;
           uniform float uTerrainHalf;
           uniform float uTerrainStep;
           uniform sampler2D uBurnMap;
           uniform sampler2D uScenarioMap;
           uniform float uWorldHalf;
           uniform vec3 uExclude[${GRASS_EXCLUDE_CIRCLES.length}];
           uniform float uBlanket[4];
           uniform vec2 uRoad[${ROAD_SPINE.length}];
           uniform float uTime;
           uniform float uCineChar;
           uniform vec3 uGrassFire;

           ${RIVER_GLSL}
           float gHash(vec2 p) {
             p = fract(p * vec2(127.1, 311.7));
             p += dot(p, p + 34.17);
             return fract(p.x * p.y);
           }
           float gNoise(vec2 p) {
             vec2 i = floor(p);
             vec2 f = fract(p);
             f = f * f * (3.0 - 2.0 * f);
             return mix(
               mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x),
               mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x),
               f.y
             );
           }
           vec3 terrainColorAt(vec2 wxz) {
             vec2 g = (wxz + uTerrainHalf) / uTerrainStep;
             vec2 kf = clamp(floor(g), vec2(0.0), vec2(uTerrainSegs - 1.0));
             vec2 f = clamp(g - kf, 0.0, 1.0);
             ivec2 k = ivec2(kf);
             vec3 c00 = texelFetch(uTerrainColor, k, 0).rgb;
             vec3 c10 = texelFetch(uTerrainColor, k + ivec2(1, 0), 0).rgb;
             vec3 c01 = texelFetch(uTerrainColor, k + ivec2(0, 1), 0).rgb;
             vec3 c11 = texelFetch(uTerrainColor, k + ivec2(1, 1), 0).rgb;
             return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
           }
           vec2 terrainAt(vec2 wxz) {
             vec2 g = (wxz + uTerrainHalf) / uTerrainStep;
             vec2 kf = clamp(floor(g), vec2(0.0), vec2(uTerrainSegs - 1.0));
             vec2 f = clamp(g - kf, 0.0, 1.0);
             ivec2 k = ivec2(kf);
             vec2 d00 = texelFetch(uTerrainData, k, 0).rg;
             vec2 d10 = texelFetch(uTerrainData, k + ivec2(1, 0), 0).rg;
             vec2 d01 = texelFetch(uTerrainData, k + ivec2(0, 1), 0).rg;
             vec2 d11 = texelFetch(uTerrainData, k + ivec2(1, 1), 0).rg;
             // exact height of the rendered terrain triangle (same split as PlaneGeometry)
             float h = (f.x + f.y <= 1.0)
               ? d00.x + f.x * (d10.x - d00.x) + f.y * (d01.x - d00.x)
               : d11.x + (1.0 - f.x) * (d01.x - d11.x) + (1.0 - f.y) * (d10.x - d11.x);
             float grassy = mix(mix(d00.y, d10.y, f.x), mix(d01.y, d11.y, f.x), f.y);
             return vec2(h, grassy);
           }
           float segDist(vec2 p, vec2 a, vec2 b) {
             vec2 ab = b - a;
             float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
             return length(p - (a + ab * t));
           }`
        )
        .replace(
          '#include <begin_vertex>',
          `// Wrap the fixed instance grid around the camera onto stable world cells
           float halfN = floor(uGridN * 0.5);
           vec2 worldCell = uCamCell + mod(aCell - uCamCell + halfN, uGridN) - halfN;
           float h1 = gHash(worldCell * 0.731 + 11.3);
           float h2 = gHash(worldCell * 1.137 - 4.1);
           float h3 = gHash(worldCell * 0.419 + 27.9);
           vec2 baseXZ = (worldCell + vec2(h1, h2)) * uCellSize;

           vec2 terr = terrainAt(baseXZ);

           // ── density: ground type, organic patches, exclusions ──
           float patchN = gNoise(baseXZ * 0.075) * 0.65 + gNoise(baseXZ * 0.31) * 0.35;
           float density = mix(0.16, 1.0, terr.y) * smoothstep(0.22, 0.62, patchN + terr.y * 0.25);

           for (int i = 0; i < ${GRASS_EXCLUDE_CIRCLES.length}; i++) {
             float d = length(baseXZ - uExclude[i].xy);
             density *= smoothstep(uExclude[i].z, uExclude[i].z + 0.35, d);
           }
           vec2 bq = abs(baseXZ - vec2(uBlanket[0], uBlanket[1])) - vec2(uBlanket[2], uBlanket[3]);
           density *= step(0.0, max(bq.x, bq.y));
           float roadLow = 0.0;
           if (baseXZ.x > -42.0 && baseXZ.x < -6.0 && baseXZ.y > 86.0 && baseXZ.y < 184.0) {
             float roadD = 1e4;
             for (int i = 0; i < ${ROAD_SPINE.length - 1}; i++) {
               roadD = min(roadD, segDist(baseXZ, uRoad[i], uRoad[i + 1]));
             }
             float ragged = roadD + (gNoise(baseXZ * 1.1) - 0.5) * 0.7;
             // short grass survives between the wheels, the shoulders are overgrown
             roadLow = 1.0 - smoothstep(0.20, 0.34, roadD);
             density = max(density * smoothstep(2.15, 2.95, ragged), roadLow * smoothstep(0.30, 0.55, gNoise(baseXZ * 0.9 + 4.0)) * 0.85);
           }
           // river and its gravel edge
           density *= smoothstep(0.9, 3.4, riverBank(baseXZ) + (h2 - 0.5) * 1.2);

           // live fire state: charred ground loses its grass, scorched grass browns
           float charAmt = 0.0;
           float scorchAmt = 0.0;
           vec2 gUv = (baseXZ + uWorldHalf) / (uWorldHalf * 2.0);
           if (gUv.x > 0.0 && gUv.x < 1.0 && gUv.y > 0.0 && gUv.y < 1.0) {
             vec4 burn = texture2D(uBurnMap, gUv);
             vec4 scen = texture2D(uScenarioMap, gUv);
             charAmt = smoothstep(0.18, 0.6, burn.b + (h3 - 0.5) * 0.2);
             scorchAmt = smoothstep(0.08, 0.7, burn.g);
             density *= 1.0 - smoothstep(0.3, 0.6, scen.r); // dug firebreak
           }

           // opening film burns (same footprint as its scorch decal)
           if (uCineChar > 0.02) {
             vec2 sp = vec2((baseXZ.x - 13.0) / 16.0, (baseXZ.y - 75.5 + 4.0) / 18.0);
             float sr = clamp(uCineChar * 1.12, 0.0, 1.12);
             float sEdge = gNoise(baseXZ * 0.18) * 0.35;
             charAmt = max(charAmt, 1.0 - smoothstep(sr * 0.45, max(0.02, sr * 0.92 + sEdge), length(sp)));
           }
           if (uGrassFire.z > 0.01) {
             float gfd = length(baseXZ - uGrassFire.xy);
             float gfEdge = (gNoise(baseXZ * 1.7) - 0.5) * 0.5;
             charAmt = max(charAmt, 1.0 - smoothstep(uGrassFire.z - 0.25, uGrassFire.z + 0.1, gfd + gfEdge));
           }

           // distance fade (shrinks into the ground rather than popping)
           float camDist = length(vec3(baseXZ.x, terr.x, baseXZ.y) - uCamPos);
           float fade = 1.0 - smoothstep(uRadius * 0.62, uRadius * 0.95, camDist);

           float keep = step(h3, density);
           float scale = keep * fade * (0.7 + h2 * 0.6);
           float heightScale = scale * mix(1.0, 0.12, charAmt) * mix(1.0, 0.6, roadLow);

           float rot = h1 * 6.2831853;
           float cr = cos(rot);
           float sr = sin(rot);
           vec3 p = position;
           p = vec3(p.x * cr - p.z * sr, p.y, p.x * sr + p.z * cr);
           p.xz *= scale;
           p.y *= heightScale;

           // wind: slow swell + gusts travelling across the clearing
           float sway = sin(uTime * 1.35 + baseXZ.x * 0.21 + baseXZ.y * 0.13) * 0.6
                      + sin(uTime * 2.7 + baseXZ.x * 0.63 - baseXZ.y * 0.41) * 0.25;
           float gust = smoothstep(0.55, 1.0, gNoise(baseXZ * 0.05 - vec2(uTime * 0.35, uTime * 0.12)));
           float bendW = aAlong * aAlong * heightScale;
           p.x += (sway * 0.07 + gust * 0.12) * bendW;
           p.z += (sway * 0.035 + gust * 0.05) * bendW;

           vec3 transformed = vec3(baseXZ.x, terr.x - 0.02 + roadLow * 0.1, baseXZ.y) + p;

           // per-clump colour variation + fire state tint
           vec3 tint = vec3(0.86 + h2 * 0.24, 0.88 + h1 * 0.2, 0.84 + h3 * 0.16);
           tint = mix(tint, vec3(1.5, 1.05, 0.55), scorchAmt * 0.75);
           tint = mix(tint, vec3(0.1, 0.09, 0.08), charAmt);
           // ground under the clump (vertex colour x albedo average, plus the
           // terrain shader's macro variation) so roots blend into the soil
           float macroVar = 0.91 + gNoise(baseXZ * 0.045) * 0.16;
           // (color_vertex runs before begin_vertex, so the tint is applied here)
           #ifdef USE_COLOR
             vColor.rgb *= tint * terrainColorAt(baseXZ) * uGroundAvg * macroVar;
           #endif`
        )
        .replace(
          '#include <shadowmap_vertex>',
          `// Sample the sun shadow at the clump's root on the ground, so every
           // blade is lit exactly like the soil it grows from (thin blades
           // sampled at their own height picked up canopy-shadow texels the
           // ground beside them did not, and turned black).
           #if defined( USE_SHADOWMAP )
             vec4 grassBladeWorldPos = worldPosition;
             worldPosition = vec4(baseXZ.x, terr.x + 0.04, baseXZ.y, 1.0);
           #endif
           #include <shadowmap_vertex>
           #if defined( USE_SHADOWMAP )
             worldPosition = grassBladeWorldPos;
           #endif`
        );
    };
    const prevCompile = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
      prevCompile(shader, renderer);
      // DoubleSide flips the normal on back faces, which turned every blade
      // seen from behind black. Blades use one soft up-facing normal instead.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
         normal = normalize(vNormal);
         nonPerturbedNormal = normal;`
      );
    };
    mat.customProgramCacheKey = () => `forest-grass-v9-${GRASS_EXCLUDE_CIRCLES.length}`;
    return mat;
  }, [uniforms]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    let cancelled = false;
    readyRef.current = false;
    mesh.visible = false;
    void compileObjectAsync(gl, mesh, camera, scene).then(() => {
      if (cancelled) return;
      readyRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [gl, camera, scene, material, geometry]);

  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry]
  );
  useEffect(
    () => () => {
      material.dispose();
    },
    [material]
  );
  useEffect(
    () => () => {
      terrainTex.data.dispose();
      terrainTex.color.dispose();
    },
    [terrainTex]
  );

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh || !readyRef.current) return;
    uniforms.uTime.value += Math.min(delta, 0.1);
    uniforms.uCineChar.value = cinematicGroundBurn.wildfireChar;
    uniforms.uGrassFire.value.z = cinematicGroundBurn.grassFireRadius;
    const cx = camera.position.x;
    const cz = camera.position.z;
    // Grass is invisible from high aerial shots: skip its vertex work there.
    const above = camera.position.y - sampleTerrainHeight(cx, cz);
    mesh.visible = above < lod.radius * 1.2;
    if (!mesh.visible) return;
    uniforms.uCamCell.value.set(Math.floor(cx / lod.cell), Math.floor(cz / lod.cell));
    uniforms.uCamPos.value.copy(camera.position);
  });

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      frustumCulled={false}
      receiveShadow={qualityPreset !== 'low'}
      raycast={() => null}
      visible={false}
    />
  );
};

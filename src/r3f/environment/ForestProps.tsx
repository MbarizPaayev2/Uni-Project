'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  FrontSide,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { compileObjectAsync } from './asyncShaderCompile';
import { useForestInitStore } from '@/store/forestInitStore';
import { useSimulationStore } from '@/store/simulationStore';
import { TERRAIN_SEGMENTS } from './ForestTerrain';
import { createSeededRng, sampleCoarseTerrainHeight, sampleTerrainHeight } from './terrainMath';
import { getForestLayout, PRESET_FRACTIONS } from './forestDistribution';
import { getPropGeometries } from './propGeometries';
import { getForestTextures } from './proceduralTextures';

const LAKE_CENTER_X = 15.5;
const LAKE_CENTER_Z = 102.0;
const LAKE_RX_SCALE = 1.15;
const LAKE_RZ_SCALE = 0.92;
const LAKE_MAX_DEPTH = 0.95;

function lakeShoreRadius(ang: number): number {
  return (
    5.4 *
    (1 +
      0.14 * Math.sin(2 * ang + 0.4) +
      0.09 * Math.cos(3 * ang - 1.1) +
      0.06 * Math.sin(5 * ang + 0.8) +
      0.04 * Math.cos(7 * ang))
  );
}

function lakePointXZ(rScale: number, ang: number): [number, number] {
  const r = lakeShoreRadius(ang) * rScale;
  return [
    LAKE_CENTER_X + Math.cos(ang) * r * LAKE_RX_SCALE,
    LAKE_CENTER_Z + Math.sin(ang) * r * LAKE_RZ_SCALE,
  ];
}

function buildLakeBoulderGeometry(): BufferGeometry {
  const rng = createSeededRng(4109);
  const base = new IcosahedronGeometry(0.46, 1);
  const geom = base.toNonIndexed();
  base.dispose();

  const pos = geom.getAttribute('position') as BufferAttribute;
  const planes: Array<{ dir: Vector3; shift: number }> = [];
  for (let p = 0; p < 6; p++) {
    planes.push({
      dir: new Vector3(rng() - 0.5, rng() - 0.45, rng() - 0.5).normalize(),
      shift: 0.68 + rng() * 0.35,
    });
  }

  const v = new Vector3();
  const colors = new Float32Array(pos.count * 3);
  const darkBase = new Color('#3c403a');
  const midGranite = new Color('#666a63');
  const weatheredTop = new Color('#848073');
  const mossTint = new Color('#4c5f35');
  const tmp = new Color();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    for (const pl of planes) {
      const dot = v.dot(pl.dir);
      if (dot > pl.shift * 0.34) {
        v.addScaledVector(pl.dir, -(dot - pl.shift * 0.34) * 0.52);
      }
    }
    const ripple =
      1.0 +
      Math.sin(v.x * 6.5 + v.z * 4.3) * 0.08 +
      Math.cos(v.y * 5.8 - v.x * 3.7) * 0.07;
    const flatBottom = v.y < -0.12 ? 0.58 : 1.0;
    v.set(v.x * ripple * 1.12, v.y * ripple * flatBottom * 0.84, v.z * ripple);
    pos.setXYZ(i, v.x, v.y, v.z);

    const hNorm = Math.max(0, Math.min(1, (v.y + 0.36) / 0.72));
    tmp.copy(darkBase).lerp(midGranite, Math.min(1, hNorm * 1.35));
    if (hNorm > 0.55) {
      tmp.lerp(weatheredTop, (hNorm - 0.55) / 0.45);
    }
    if (v.y > 0.08 && Math.sin(v.x * 9.0 + v.z * 7.0) > 0.15) {
      tmp.lerp(mossTint, 0.36);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geom.setAttribute('color', new BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

function buildLakeCobbleGeometry(): BufferGeometry {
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

function buildLilyPadGeometry(): BufferGeometry {
  const segs = 14;
  const notchAngle = 0.46;
  const arc = Math.PI * 2 - notchAngle;
  const radius = 0.21;

  const positions = new Float32Array((segs + 2) * 3);
  const colors = new Float32Array((segs + 2) * 3);
  const indices: number[] = [];

  const cCenter = new Color('#587d37');
  const cRim = new Color('#39632b');
  const cBronze = new Color('#54592c');
  const tmp = new Color();

  // Center vertex
  positions[0] = 0;
  positions[1] = 0;
  positions[2] = 0;
  colors[0] = cCenter.r;
  colors[1] = cCenter.g;
  colors[2] = cCenter.b;

  for (let i = 0; i <= segs; i++) {
    const a = notchAngle * 0.5 + (i / segs) * arc;
    const wob = 1.0 + Math.sin(a * 5.0) * 0.04;
    const r = radius * wob;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = 0.008 + Math.sin(a * 7.0) * 0.0025;

    const vIdx = i + 1;
    positions[vIdx * 3] = x;
    positions[vIdx * 3 + 1] = y;
    positions[vIdx * 3 + 2] = z;

    tmp.copy(cRim).lerp(cBronze, Math.max(0, Math.sin(a * 3.0) * 0.45));
    colors[vIdx * 3] = tmp.r;
    colors[vIdx * 3 + 1] = tmp.g;
    colors[vIdx * 3 + 2] = tmp.b;

    if (i < segs) {
      indices.push(0, vIdx + 1, vIdx);
    }
  }

  const geom = new BufferGeometry();
  geom.setAttribute('position', new BufferAttribute(positions, 3));
  geom.setAttribute('color', new BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

const LAKE_WATER_VERTEX_SHADER = /* glsl */ `
  attribute float aDepth;
  uniform float uTime;

  varying vec3 vWorldPos;
  varying float vDepth;
  varying float vCamDist;

  void main() {
    vec3 pos = position;
    // Gentle breeze swell damped near shoreline so edges remain seamlessly pinned
    float swellAmp = smoothstep(0.06, 0.55, aDepth) * 0.006;
    float swell = sin(pos.x * 1.6 + uTime * 1.25) * cos(pos.z * 1.4 - uTime * 0.95);
    pos.y += swell * swellAmp;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    vDepth = aDepth;
    vCamDist = length(cameraPosition - worldPos.xyz);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const LAKE_WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uZenithColor;
  uniform vec3 uMidSkyColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uCanopyColor;
  uniform vec3 uShallowColor;
  uniform vec3 uMidWaterColor;
  uniform vec3 uDeepWaterColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec3 vWorldPos;
  varying float vDepth;
  varying float vCamDist;

  float wHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float wNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = wHash(i);
    float b = wHash(i + vec2(1.0, 0.0));
    float c = wHash(i + vec2(0.0, 1.0));
    float d = wHash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float waterWaveHeight(vec2 xz, float t) {
    vec2 p1 = xz * 0.92 + vec2(t * 0.22, -t * 0.15);
    vec2 p2 = xz * 2.25 + vec2(-t * 0.31, -t * 0.26);
    vec2 p3 = xz * 5.40 + vec2(t * 0.48, t * 0.37);
    float n1 = wNoise(p1);
    float n2 = wNoise(p2);
    float n3 = wNoise(p3);
    float dirWave = sin(xz.x * 1.85 - xz.y * 1.25 + t * 1.35) * 0.5 + 0.5;
    return n1 * 0.46 + n2 * 0.31 + n3 * 0.15 + dirWave * 0.08;
  }

  void main() {
    float shoreFeather = smoothstep(0.0, 0.10, vDepth);
    if (shoreFeather <= 0.002) discard;

    // Dual-scrolled procedural ripple normal
    float eps = 0.055;
    float hC = waterWaveHeight(vWorldPos.xz, uTime);
    float hX = waterWaveHeight(vWorldPos.xz + vec2(eps, 0.0), uTime);
    float hZ = waterWaveHeight(vWorldPos.xz + vec2(0.0, eps), uTime);
    float rippleStrength = mix(0.028, 0.078, smoothstep(0.0, 0.28, vDepth));
    vec3 N = normalize(vec3(
      (hC - hX) / eps * rippleStrength,
      1.0,
      (hC - hZ) / eps * rippleStrength
    ));

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 R = reflect(-V, N);
    R.y = max(R.y, 0.02);

    // Sky + pine canopy reflection gradient matching ForestAtmosphere
    float skyT1 = smoothstep(0.0, 0.24, R.y);
    float skyT2 = smoothstep(0.18, 0.82, R.y);
    vec3 skyRefl = mix(uHorizonColor, uMidSkyColor, skyT1);
    skyRefl = mix(skyRefl, uZenithColor, skyT2);
    float canopyMask = (1.0 - smoothstep(0.04, 0.26, R.y))
      * (0.45 + 0.45 * (1.0 - smoothstep(0.08, 0.62, vDepth)));
    vec3 reflCol = mix(skyRefl, uCanopyColor, clamp(canopyMask, 0.0, 0.78));

    // Depth-based water absorption + subtle shallow caustics
    float shallowBand = smoothstep(0.0, 0.22, vDepth);
    float deepBand = smoothstep(0.20, 0.68, vDepth);
    float causticPattern = waterWaveHeight(vWorldPos.xz * 1.75 + vec2(0.0, uTime * 0.16), uTime * 0.85);
    float caustic = smoothstep(0.55, 0.84, causticPattern)
      * (1.0 - smoothstep(0.10, 0.40, vDepth))
      * smoothstep(0.01, 0.06, vDepth);
    vec3 shallowTint = uShallowColor * (0.86 + caustic * 0.42);
    vec3 bodyCol = mix(shallowTint, uMidWaterColor, shallowBand);
    bodyCol = mix(bodyCol, uDeepWaterColor, deepBand);

    // Schlick Fresnel (power 4.0) + crisp sun sparkle
    float fresnel = 0.025 + 0.975 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
    vec3 H = normalize(normalize(uSunDir) + V);
    float specTight = pow(max(dot(N, H), 0.0), 320.0) * 1.45;
    float specBroad = pow(max(dot(N, H), 0.0), 42.0) * 0.16;
    vec3 sunGlint = uSunColor * (specTight + specBroad) * smoothstep(0.02, 0.14, vDepth);

    vec3 col = mix(bodyCol, reflCol, clamp(fresnel * 0.90, 0.0, 0.92)) + sunGlint;

    float bodyAlpha = mix(0.26, 0.95, smoothstep(0.02, 0.48, vDepth));
    float alpha = clamp(mix(bodyAlpha, 0.98, fresnel * 0.70) * shoreFeather, 0.0, 0.98);

    // Exponential scene fog matching ForestAtmosphere fogExp2
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vCamDist * vCamDist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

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
  }, [qualityPreset, layout]);

  const castPropShadow = qualityPreset === 'high';

  const waterSurfaceRef = useRef<Mesh | null>(null);
  const lakeBoulderRef = useRef<InstancedMesh | null>(null);
  const lakeCobbleRef = useRef<InstancedMesh | null>(null);
  const lakeReedRef = useRef<InstancedMesh | null>(null);
  const lakeCattailRef = useRef<InstancedMesh | null>(null);
  const lakeLilyRef = useRef<InstancedMesh | null>(null);

  const lakeData = useMemo(() => {
    const useDetail = qualityPreset !== 'low';
    const terrainSegs = TERRAIN_SEGMENTS[qualityPreset];

    // Sample coarse terrain height inside water footprint & shoreline so waterY clears
    // coarse terrain triangles cleanly while sitting naturally nestled inside the banks
    let maxCoarseInside = sampleCoarseTerrainHeight(LAKE_CENTER_X, LAKE_CENTER_Z, terrainSegs);
    for (const rScale of [0.35, 0.68, 0.88, 1.0]) {
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const [sx, sz] = lakePointXZ(rScale, a);
        const cy = sampleCoarseTerrainHeight(sx, sz, terrainSegs);
        if (cy > maxCoarseInside) maxCoarseInside = cy;
      }
    }
    const waterY = maxCoarseInside + 0.16;

    const sampleBedY = (rScale: number, ang: number, wx: number, wz: number): number => {
      // Natural deeper bowl in the center, gentle sandy shelf near coves & shore
      const coveDepthMod =
        1.0 +
        0.08 * Math.sin(ang * 3.0 + 0.5) -
        0.05 * Math.cos(ang * 5.0 - 0.9);
      let depth = 0;
      if (rScale < 0.995) {
        const t = Math.max(0, Math.min(1, rScale / 0.995));
        depth = LAKE_MAX_DEPTH * (1 - t * t * (0.45 + 0.55 * t)) * coveDepthMod;
      }
      const rawBed = waterY - depth;
      if (rScale >= 0.84) {
        // Keep shallow shelf and shoreline rim strictly above coarse terrain triangles
        const coarseY = sampleCoarseTerrainHeight(wx, wz, terrainSegs);
        return Math.max(rawBed, coarseY + 0.015);
      }
      return rawBed;
    };

    const sampleBasinSurfaceY = (
      rScale: number,
      ang: number,
      wx: number,
      wz: number
    ): number => {
      if (rScale <= 0.98) {
        return sampleBedY(rScale, ang, wx, wz);
      }
      const terrainY = sampleTerrainHeight(wx, wz);
      const coarseY = sampleCoarseTerrainHeight(wx, wz, terrainSegs);
      const rimNoise = Math.sin(ang * 4.0 + 0.7) * 0.02 + Math.cos(ang * 7.0) * 0.012;
      const crestY = Math.max(waterY + 0.11 + rimNoise, terrainY + 0.04, coarseY + 0.03);
      if (rScale <= 1.08) {
        const t = Math.max(0, (rScale - 0.98) / 0.1);
        const rimBase = sampleBedY(0.98, ang, wx, wz);
        return rimBase + (crestY - rimBase) * t;
      }
      const outerTarget = Math.min(terrainY, coarseY) - 0.06;
      if (rScale <= 1.25) {
        const t = (rScale - 1.08) / (1.42 - 1.08);
        return Math.max(coarseY + 0.01, crestY + (outerTarget - crestY) * t);
      }
      const t = Math.min(1, (rScale - 1.08) / (1.42 - 1.08));
      return rScale >= 1.41
        ? outerTarget
        : Math.max(coarseY - 0.06, crestY + (outerTarget - crestY) * t);
    };

    // Multi-ring continuous basin + embankment skirt (depth_center -> submerged shelf -> wet rim -> outer blend)
    const segs = 64;
    const basinRings = [0.0, 0.36, 0.66, 0.85, 0.96, 1.05, 1.20, 1.42];
    const bankPos: number[] = [];
    const bankUv: number[] = [];
    const bankCol: number[] = [];
    const bankIdx: number[] = [];

    const cDeepSilt = new Color('#272d21');
    const cShallowSand = new Color('#6d6552');
    const cWetSoil = new Color('#353126');
    const cMossBank = new Color('#3e4c2e');
    const cValleyFade = new Color('#3c4b2e');
    const colTmp = new Color();

    for (let rIdx = 0; rIdx < basinRings.length; rIdx++) {
      const rScale = basinRings[rIdx];
      for (let s = 0; s <= segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const [wx, wz] = lakePointXZ(rScale, ang);
        const wy = sampleBasinSurfaceY(rScale, ang, wx, wz);

        bankPos.push(wx, wy, wz);
        bankUv.push(wx * 0.22, wz * 0.22);

        const pebblePatch = 0.5 + 0.5 * Math.sin(wx * 1.4 + wz * 1.1);
        if (rScale <= 0.38) {
          colTmp.copy(cDeepSilt);
        } else if (rScale <= 0.88) {
          const t = (rScale - 0.38) / 0.5;
          colTmp.copy(cDeepSilt).lerp(cShallowSand, t * (0.85 + 0.15 * pebblePatch));
        } else if (rScale <= 1.06) {
          const t = (rScale - 0.88) / 0.18;
          colTmp.copy(cShallowSand).lerp(cWetSoil, t);
        } else if (rScale <= 1.24) {
          const t = (rScale - 1.06) / 0.18;
          colTmp.copy(cWetSoil).lerp(cMossBank, t);
        } else {
          const t = Math.min(1, (rScale - 1.24) / 0.18);
          colTmp.copy(cMossBank).lerp(cValleyFade, t);
        }
        bankCol.push(colTmp.r, colTmp.g, colTmp.b);
      }
    }

    const stride = segs + 1;
    for (let rIdx = 0; rIdx < basinRings.length - 1; rIdx++) {
      for (let s = 0; s < segs; s++) {
        const a = rIdx * stride + s;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        // CCW winding facing +Y upward
        bankIdx.push(a, b, c, b, d, c);
      }
    }

    const basinGeo = new BufferGeometry();
    basinGeo.setAttribute('position', new BufferAttribute(new Float32Array(bankPos), 3));
    basinGeo.setAttribute('uv', new BufferAttribute(new Float32Array(bankUv), 2));
    basinGeo.setAttribute('color', new BufferAttribute(new Float32Array(bankCol), 3));
    basinGeo.setIndex(bankIdx);
    basinGeo.computeVertexNormals();

    // Multi-ring subdivided water surface matching exact polar shoreline contour + aDepth attribute
    const waterRings = [0.0, 0.16, 0.34, 0.52, 0.68, 0.81, 0.90, 0.96, 0.99, 1.012];
    const waterPos: number[] = [];
    const waterUv: number[] = [];
    const waterDepth: number[] = [];
    const waterIdx: number[] = [];

    for (let rIdx = 0; rIdx < waterRings.length; rIdx++) {
      const rScale = waterRings[rIdx];
      for (let s = 0; s <= segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const [wx, wz] = lakePointXZ(rScale, ang);
        waterPos.push(wx - LAKE_CENTER_X, 0, wz - LAKE_CENTER_Z);
        waterUv.push(
          0.5 + Math.cos(ang) * rScale * 0.5,
          0.5 + Math.sin(ang) * rScale * 0.5
        );
        const bedY = sampleBedY(rScale, ang, wx, wz);
        const depth = rScale >= 0.995 ? 0.0 : Math.max(0.0, waterY - bedY);
        waterDepth.push(depth);
      }
    }

    for (let rIdx = 0; rIdx < waterRings.length - 1; rIdx++) {
      for (let s = 0; s < segs; s++) {
        const a = rIdx * stride + s;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        waterIdx.push(a, b, c, b, d, c);
      }
    }

    const waterGeo = new BufferGeometry();
    waterGeo.setAttribute('position', new BufferAttribute(new Float32Array(waterPos), 3));
    waterGeo.setAttribute('uv', new BufferAttribute(new Float32Array(waterUv), 2));
    waterGeo.setAttribute('aDepth', new BufferAttribute(new Float32Array(waterDepth), 1));
    waterGeo.setIndex(waterIdx);
    waterGeo.computeVertexNormals();

    const waterMat = new ShaderMaterial({
      vertexShader: LAKE_WATER_VERTEX_SHADER,
      fragmentShader: LAKE_WATER_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: FrontSide,
      toneMapped: true,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new Vector3(220, 145, -140).normalize() },
        uSunColor: { value: new Color('#ffdca8') },
        uZenithColor: { value: new Color('#3d5e75') },
        uMidSkyColor: { value: new Color('#6f8f9e') },
        uHorizonColor: { value: new Color('#bdb090') },
        uCanopyColor: { value: new Color('#263825') },
        uShallowColor: { value: new Color('#6d6552') },
        uMidWaterColor: { value: new Color('#1d5e58') },
        uDeepWaterColor: { value: new Color('#0d2f3b') },
        uFogColor: { value: new Color('#5c6d5c') },
        uFogDensity: { value: 0.00066 },
      },
    });

    const basinMat = new MeshStandardMaterial({
      vertexColors: true,
      map: textures.groundMap,
      normalMap: useDetail ? textures.groundNormalMap : null,
      normalScale: useDetail ? new Vector2(0.55, 0.55) : undefined,
      roughness: 0.9,
      metalness: 0.02,
      side: FrontSide,
    });

    const boulderGeo = buildLakeBoulderGeometry();
    const boulderMat = new MeshStandardMaterial({
      vertexColors: true,
      map: textures.groundMap,
      normalMap: useDetail ? textures.groundNormalMap : null,
      normalScale: useDetail ? new Vector2(0.65, 0.65) : undefined,
      roughness: 0.88,
      metalness: 0.04,
      side: FrontSide,
    });

    const cobbleGeo = buildLakeCobbleGeometry();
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

    const lilyGeo = buildLilyPadGeometry();
    const lilyMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.04,
      side: DoubleSide,
    });

    // Deterministic instanced placement along rocky points, gravelly bars, coves, and bays
    const rng = createSeededRng(7919);
    const dummyMat = new Matrix4();
    const posVec = new Vector3();
    const quat = new Quaternion();
    const scaleVec = new Vector3();

    // 1) Clustered angular boulders & flat mossy slabs around 5 natural rocky outcrops
    const boulderClusters = [
      { ang: 0.22, count: 7 },
      { ang: 0.84, count: 5 },
      { ang: 2.66, count: 6 },
      { ang: 3.88, count: 7 },
      { ang: 4.52, count: 5 },
    ];
    const boulderCount = boulderClusters.reduce((acc, c) => acc + c.count, 0);
    const boulderMatrices = new Float32Array(boulderCount * 16);
    const boulderColors = new Float32Array(boulderCount * 3);
    let bIdx = 0;

    for (const cluster of boulderClusters) {
      for (let k = 0; k < cluster.count; k++) {
        const isAnchor = k === 0;
        const isSlab = k % 3 === 1;
        const ang = cluster.ang + (rng() - 0.5) * 0.42;
        const rScale = isAnchor ? 1.01 + rng() * 0.07 : 0.91 + rng() * 0.22;
        const [bx, bz] = lakePointXZ(rScale, ang);
        const surfaceY = sampleBasinSurfaceY(rScale, ang, bx, bz);

        const baseS = isAnchor ? 1.15 + rng() * 0.45 : 0.48 + rng() * 0.62;
        const sx = baseS * (0.9 + rng() * 0.4);
        const sy = isSlab ? baseS * (0.26 + rng() * 0.14) : baseS * (0.55 + rng() * 0.4);
        const sz = baseS * (0.85 + rng() * 0.35);

        const by = surfaceY + sy * 0.1;
        posVec.set(bx, by, bz);
        const yaw = rng() * Math.PI * 2;
        const pitch = (rng() - 0.5) * 0.22;
        const roll = (rng() - 0.5) * 0.22;
        const cy = Math.cos(yaw * 0.5);
        const syaw = Math.sin(yaw * 0.5);
        const cp = Math.cos(pitch * 0.5);
        const sp = Math.sin(pitch * 0.5);
        const cr = Math.cos(roll * 0.5);
        const sr = Math.sin(roll * 0.5);
        quat.set(
          sr * cp * cy - cr * sp * syaw,
          cr * sp * cy + sr * cp * syaw,
          cr * cp * syaw - sr * sp * cy,
          cr * cp * cy + sr * sp * syaw
        );
        scaleVec.set(sx, sy, sz);
        dummyMat.compose(posVec, quat, scaleVec);
        dummyMat.toArray(boulderMatrices, bIdx * 16);

        const shade = rScale < 0.99 ? 0.72 + rng() * 0.14 : 0.88 + rng() * 0.22;
        colTmp.setRGB(shade, shade * (0.98 + rng() * 0.04), shade * 0.95);
        boulderColors[bIdx * 3] = colTmp.r;
        boulderColors[bIdx * 3 + 1] = colTmp.g;
        boulderColors[bIdx * 3 + 2] = colTmp.b;
        bIdx++;
      }
    }

    // 2) Shoreline cobbles & pebbles tucked in wet shallows and gravel bars
    const cobbleCount = 96;
    const cobbleMatrices = new Float32Array(cobbleCount * 16);
    const cobbleColors = new Float32Array(cobbleCount * 3);
    const cobblePalette = [new Color('#8a8373'), new Color('#6d7273'), new Color('#58554d')];

    for (let i = 0; i < cobbleCount; i++) {
      const ang = (i / cobbleCount) * Math.PI * 2 + (rng() - 0.5) * 0.22;
      const rScale = 0.87 + rng() * 0.2;
      const [cx, cz] = lakePointXZ(rScale, ang);
      const surfaceY = sampleBasinSurfaceY(rScale, ang, cx, cz);
      const cy = surfaceY + 0.015;

      posVec.set(cx, cy, cz);
      const yaw = rng() * Math.PI * 2;
      quat.set(0, Math.sin(yaw * 0.5), 0, Math.cos(yaw * 0.5));
      const s = 0.65 + rng() * 1.15;
      scaleVec.set(s * (0.85 + rng() * 0.35), s * (0.65 + rng() * 0.4), s * (0.85 + rng() * 0.35));
      dummyMat.compose(posVec, quat, scaleVec);
      dummyMat.toArray(cobbleMatrices, i * 16);

      const baseCol = cobblePalette[i % cobblePalette.length];
      const wetFactor = rScale < 0.99 ? 0.68 : 0.92 + rng() * 0.16;
      cobbleColors[i * 3] = baseCol.r * wetFactor;
      cobbleColors[i * 3 + 1] = baseCol.g * wetFactor;
      cobbleColors[i * 3 + 2] = baseCol.b * wetFactor;
    }

    // 3) Lush reed/sedge & cattail clumps in 5 sheltered shoreline coves
    const coveAngles = [1.45, 2.09, 3.14, 5.05, 5.76];
    const reedCount = 45;
    const reedMatrices = new Float32Array(reedCount * 16);
    const reedColors = new Float32Array(reedCount * 3);
    const cattailCount = 25;
    const cattailMatrices = new Float32Array(cattailCount * 16);
    const cattailColors = new Float32Array(cattailCount * 3);

    for (let i = 0; i < reedCount; i++) {
      const coveAng = coveAngles[i % coveAngles.length];
      const ang = coveAng + (rng() - 0.5) * 0.44;
      const rScale = 0.89 + rng() * 0.14;
      const [rx, rz] = lakePointXZ(rScale, ang);
      const surfaceY = sampleBasinSurfaceY(rScale, ang, rx, rz);
      const ry = surfaceY - 0.04;

      posVec.set(rx, ry, rz);
      const yaw = rng() * Math.PI * 2;
      quat.set(0, Math.sin(yaw * 0.5), 0, Math.cos(yaw * 0.5));
      const s = 0.78 + rng() * 0.52;
      scaleVec.set(s, s * (0.85 + rng() * 0.35), s);
      dummyMat.compose(posVec, quat, scaleVec);
      dummyMat.toArray(reedMatrices, i * 16);

      const tint = 0.82 + rng() * 0.3;
      reedColors[i * 3] = tint;
      reedColors[i * 3 + 1] = tint * (0.96 + rng() * 0.08);
      reedColors[i * 3 + 2] = tint * 0.9;
    }

    for (let i = 0; i < cattailCount; i++) {
      const coveAng = coveAngles[i % coveAngles.length];
      const ang = coveAng + (rng() - 0.5) * 0.34;
      const rScale = 0.9 + rng() * 0.11;
      const [kx, kz] = lakePointXZ(rScale, ang);
      const surfaceY = sampleBasinSurfaceY(rScale, ang, kx, kz);
      const ky = surfaceY - 0.04;

      posVec.set(kx, ky, kz);
      const yaw = rng() * Math.PI * 2;
      const lean = 0.04 + rng() * 0.1;
      const cy = Math.cos(yaw * 0.5);
      const syaw = Math.sin(yaw * 0.5);
      const cl = Math.cos(lean * 0.5);
      const sl = Math.sin(lean * 0.5);
      quat.set(sl * cy, cl * syaw, -sl * syaw, cl * cy);

      const s = 0.85 + rng() * 0.34;
      scaleVec.set(s, s * (0.9 + rng() * 0.24), s);
      dummyMat.compose(posVec, quat, scaleVec);
      dummyMat.toArray(cattailMatrices, i * 16);

      const tint = 0.86 + rng() * 0.22;
      cattailColors[i * 3] = tint;
      cattailColors[i * 3 + 1] = tint;
      cattailColors[i * 3 + 2] = tint;
    }

    // 4) Floating water-lily pads in 2 calm shallow bays
    const lilyBays = [
      { ang: 2.09, count: 11 },
      { ang: 5.72, count: 9 },
    ];
    const lilyCount = lilyBays.reduce((acc, b) => acc + b.count, 0);
    const lilyMatrices = new Float32Array(lilyCount * 16);
    const lilyColors = new Float32Array(lilyCount * 3);
    let lIdx = 0;

    for (const bay of lilyBays) {
      for (let k = 0; k < bay.count; k++) {
        const ang = bay.ang + (rng() - 0.5) * 0.42;
        const rScale = 0.76 + rng() * 0.13;
        const [lx, lz] = lakePointXZ(rScale, ang);

        posVec.set(lx, waterY + 0.011, lz);
        const yaw = rng() * Math.PI * 2;
        quat.set(0, Math.sin(yaw * 0.5), 0, Math.cos(yaw * 0.5));
        const s = 0.68 + rng() * 0.56;
        scaleVec.set(s, 1.0, s * (0.92 + rng() * 0.16));
        dummyMat.compose(posVec, quat, scaleVec);
        dummyMat.toArray(lilyMatrices, lIdx * 16);

        const tint = 0.85 + rng() * 0.25;
        lilyColors[lIdx * 3] = tint;
        lilyColors[lIdx * 3 + 1] = tint * (0.98 + rng() * 0.06);
        lilyColors[lIdx * 3 + 2] = tint * 0.92;
        lIdx++;
      }
    }

    return {
      waterY,
      basinGeo,
      basinMat,
      waterGeo,
      waterMat,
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
      lilyGeo,
      lilyMat,
      lilyCount,
      lilyMatrices,
      lilyColors,
    };
  }, [qualityPreset, textures]);

  useEffect(() => {
    populateInstancedMesh(
      lakeBoulderRef.current,
      lakeData.boulderMatrices,
      lakeData.boulderColors,
      lakeData.boulderCount
    );
    populateInstancedMesh(
      lakeCobbleRef.current,
      lakeData.cobbleMatrices,
      lakeData.cobbleColors,
      lakeData.cobbleCount
    );
    populateInstancedMesh(
      lakeReedRef.current,
      lakeData.reedMatrices,
      lakeData.reedColors,
      lakeData.reedCount
    );
    populateInstancedMesh(
      lakeCattailRef.current,
      lakeData.cattailMatrices,
      lakeData.cattailColors,
      lakeData.cattailCount
    );
    populateInstancedMesh(
      lakeLilyRef.current,
      lakeData.lilyMatrices,
      lakeData.lilyColors,
      lakeData.lilyCount
    );
  }, [lakeData]);

  useFrame((_, delta) => {
    lakeData.waterMat.uniforms.uTime.value += Math.min(0.05, delta);
  });

  useEffect(() => {
    return () => {
      lakeData.basinGeo.dispose();
      lakeData.basinMat.dispose();
      lakeData.waterGeo.dispose();
      lakeData.waterMat.dispose();
      lakeData.boulderGeo.dispose();
      lakeData.boulderMat.dispose();
      lakeData.cobbleGeo.dispose();
      lakeData.cobbleMat.dispose();
      lakeData.reedGeo.dispose();
      lakeData.reedMat.dispose();
      lakeData.cattailGeo.dispose();
      lakeData.cattailMat.dispose();
      lakeData.lilyGeo.dispose();
      lakeData.lilyMat.dispose();
    };
  }, [lakeData]);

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
  }, [gl, camera, scene, rockMaterial, logMaterial, lakeData]);

  return (
    <group ref={groupRef} visible={false} name="forest-props">
      <instancedMesh
        ref={rockRef}
        args={[propGeoms.rockBoulder, undefined, Math.max(1, layout.rockCount)]}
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

      {/* Woodland Spring Lake (visible in Act 1 aerial & lakeside establishing shots) */}
      <group name="woodland-spring-pond">
        <mesh
          geometry={lakeData.basinGeo}
          material={lakeData.basinMat}
          receiveShadow={qualityPreset !== 'low'}
        />
        <mesh
          ref={waterSurfaceRef}
          geometry={lakeData.waterGeo}
          material={lakeData.waterMat}
          position={[LAKE_CENTER_X, lakeData.waterY, LAKE_CENTER_Z]}
        />
        <instancedMesh
          ref={lakeBoulderRef}
          args={[lakeData.boulderGeo, undefined, lakeData.boulderCount]}
          material={lakeData.boulderMat}
          castShadow={castPropShadow}
          receiveShadow={qualityPreset !== 'low'}
          frustumCulled={false}
        />
        <instancedMesh
          ref={lakeCobbleRef}
          args={[lakeData.cobbleGeo, undefined, lakeData.cobbleCount]}
          material={lakeData.cobbleMat}
          receiveShadow={qualityPreset !== 'low'}
          frustumCulled={false}
        />
        <instancedMesh
          ref={lakeReedRef}
          args={[lakeData.reedGeo, undefined, lakeData.reedCount]}
          material={lakeData.reedMat}
          castShadow={castPropShadow}
          receiveShadow={qualityPreset !== 'low'}
          frustumCulled={false}
        />
        <instancedMesh
          ref={lakeCattailRef}
          args={[lakeData.cattailGeo, undefined, lakeData.cattailCount]}
          material={lakeData.cattailMat}
          castShadow={castPropShadow}
          receiveShadow={qualityPreset !== 'low'}
          frustumCulled={false}
        />
        <instancedMesh
          ref={lakeLilyRef}
          args={[lakeData.lilyGeo, undefined, lakeData.lilyCount]}
          material={lakeData.lilyMat}
          receiveShadow={qualityPreset !== 'low'}
          frustumCulled={false}
        />
      </group>
    </group>
  );
};

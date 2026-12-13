'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferAttribute,
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import { BurningLimbs } from './BurningLimbs';
import { Tanker } from './Tanker';
import { WildfireSmoke } from './WildfireSmoke';
import { cinematicSky } from './cinematicSky';
import { cinematicGroundBurn } from './cinematicGroundBurn';
import { compileObjectAsync } from '@/r3f/environment/asyncShaderCompile';
import { TERRAIN_SEGMENTS } from '@/r3f/environment/ForestTerrain';
import { scenePointLights } from '@/r3f/environment/ScenePointLightRig';
import { sampleCoarseTerrainHeight, sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { FALLS_HEAD_POOL, RIVER_GLSL } from '@/r3f/environment/riverMath';
import { getSmokeSpriteTexture } from '@/r3f/fire/fireTextures';
import { windDirectionToVector2 } from '@/simulation/wind';
import { CINEMATIC_FIRE_PARAMS } from './realFireSync';
import { useSimulationStore } from '@/store/simulationStore';

function createFlameSpriteTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  // Ragged tongue of fire: wide hot base, torn edges, thin licking tips
  const hash = (x: number, y: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const noise = (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = (x - ix) * (x - ix) * (3 - 2 * (x - ix));
    const fy = (y - iy) * (y - iy) * (3 - 2 * (y - iy));
    const a = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * fx;
    const b = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * fx;
    return a + (b - a) * fy;
  };
  const step = (a: number, b: number, v: number) => {
    const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  const img = ctx.createImageData(size, size);
  for (let py = 0; py < size; py++) {
    const h = 1 - (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const u = ((px + 0.5) / size) * 2 - 1;
      const bend = (noise(h * 3.2, 4.7) - 0.5) * 0.75 * h;
      const turb = noise(u * 4.2 + 9, h * 5.5) * 0.65 + noise(u * 10 + 3, h * 11) * 0.35;
      const width = 0.72 * Math.pow(Math.max(0, 1 - h), 0.62) * step(-0.04, 0.16, h);
      const body = width - Math.abs(u - bend) + (turb - 0.56) * (0.25 + h * 0.75);
      const a = step(0, 0.3, body) * step(0, 0.1, h) * (1 - step(0.8, 0.97, h));
      const hot = step(0.12, 0.62, body) * (1 - h * 0.75);
      const o = (py * size + px) * 4;
      img.data[o] = 205 + 50 * step(0, 0.35, body);
      img.data[o + 1] = 52 + 92 * step(0.02, 0.4, body) * (1 - h * 0.4) + 76 * hot;
      img.data[o + 2] = 8 + 84 * hot * hot;
      img.data[o + 3] = 225 * a;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new CanvasTexture(canvas);
  tex.wrapS = ClampToEdgeWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWaterStreakTexture(): CanvasTexture {
  const w = 64;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  for (let i = 0; i < 5; i++) {
    const sx = w * (0.28 + i * 0.11);
    const sy = h * (0.18 + (i % 2) * 0.12);
    const ey = h * (0.85 - (i % 3) * 0.08);
    const grad = ctx.createLinearGradient(sx, sy, sx, ey);
    grad.addColorStop(0, 'rgba(224, 242, 254, 0)');
    grad.addColorStop(0.25, 'rgba(224, 242, 254, 0.55)');
    grad.addColorStop(0.65, 'rgba(186, 230, 253, 0.72)');
    grad.addColorStop(1, 'rgba(241, 245, 249, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 7 - i * 0.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (i % 2 === 0 ? 3 : -3), ey);
    ctx.stroke();
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createHoseJetTexture(): CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 2, c, c, c * 0.94);
  grad.addColorStop(0, 'rgba(248, 252, 255, 0.95)');
  grad.addColorStop(0.35, 'rgba(224, 242, 254, 0.72)');
  grad.addColorStop(0.7, 'rgba(186, 230, 253, 0.28)');
  grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.95, 0, Math.PI * 2);
  ctx.fill();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createEmberSpriteTexture(): CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 245, 200, 1)');
  grad.addColorStop(0.35, 'rgba(255, 140, 24, 0.85)');
  grad.addColorStop(1, 'rgba(220, 40, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
import {
  CAMPFIRE_POS,
  BUCKET_HEIGHT,
  EMBER_LANDING_POS,
  HOSE_TARGETS,
  bucketDrip,
  evaluateBucketPose,
  headPoolWash,
  hoseTargetFlame,
  type CinematicStoryState,
} from './timeline';

const CINEMATIC_WIND = windDirectionToVector2(CINEMATIC_FIRE_PARAMS.windDirection);
const WILDFIRE_CENTER_X = EMBER_LANDING_POS[0] + CINEMATIC_WIND.x * 15.0;
const WILDFIRE_CENTER_Z = EMBER_LANDING_POS[2] + CINEMATIC_WIND.z * 15.0;

const GRASS_FIRE_FLAMES = 72;
const FIRST_FLAMES = 9; // at the ember itself, before there is a ring
const HOSE_FLAMES = 13; // per hose target
interface FireClusterNode {
  x: number;
  z: number;
  baseScale: number;
  ignitionDelay: number; // 0..1 across Scene 04 -> Scene 05
  phase: number;
}

const FIRE_CLUSTER_NODES: FireClusterNode[] = (() => {
  // A wildfire advances as a wide, ragged front perpendicular to its run
  // (here uphill from the ember landing into the pine grove), not as a
  // single-file line of flames. Nodes form rows across the front; each row
  // ignites in turn, flares, then dies back to embers behind the new front.
  const nodes: FireClusterNode[] = [];
  const rows = 8;
  const cols = 8;
  const dx = CINEMATIC_WIND.x * 27.0;
  const dz = CINEMATIC_WIND.z * 27.0;
  const len = Math.hypot(dx, dz);
  const fx = dx / len;
  const fz = dz / len;
  const px = -fz;
  const pz = fx;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const width = 3.0 + t * 20.0;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const seedA = Math.sin(i * 19.37) * 0.5 + 0.5;
      const seedB = Math.cos(i * 31.17) * 0.5 + 0.5;
      const u = (c + 0.5) / cols * 2 - 1 + (seedA - 0.5) * 0.22;
      // flanks lag behind the head of the fire
      const along = t * len - u * u * width * 0.28 + (seedB - 0.5) * 2.2;
      const across = u * width * 0.5;
      nodes.push({
        x: EMBER_LANDING_POS[0] + fx * along + px * across,
        z: EMBER_LANDING_POS[2] + fz * along + pz * across,
        baseScale: 1.4 + t * 3.4 + seedA * 1.5,
        ignitionDelay: Math.min(0.92, t * 0.82 + u * u * 0.06 + seedB * 0.05),
        phase: i * 1.37,
      });
    }
  }
  return nodes;
})();

const SCORCH_VERT = `
  varying vec2 vLocalXZ;
  void main() {
    vLocalXZ = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SCORCH_FRAG = `
  uniform float uCharAmount;
  uniform float uHotEmbers;
  uniform float uTime;
  uniform vec2 uCentre;
  varying vec2 vLocalXZ;
  ${RIVER_GLSL}

  float h(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.17);
    return fract(p.x * p.y);
  }
  float n(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(h(i), h(i + vec2(1.0, 0.0)), f.x),
      mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    // Smooth organic elliptical footprint oriented along wildfire uphill sweep
    vec2 p = vec2(vLocalXZ.x / 16.0, (vLocalXZ.y + 4.0) / 18.0);
    float dist = length(p);
    float edge = n(vLocalXZ * 0.18 + vec2(4.1, 2.7)) * 0.35;
    float radiusMax = clamp(uCharAmount * 1.12, 0.0, 1.12);
    vec2 edgeFade = 1.0 - smoothstep(vec2(19.0, 21.0), vec2(26.5, 28.5), abs(vLocalXZ));
    float mask = (1.0 - smoothstep(radiusMax * 0.45, max(0.02, radiusMax + edge), dist)) * edgeFade.x * edgeFade.y;
    // the fire stops at the river
    mask *= smoothstep(0.6, 2.4, riverBank(vLocalXZ + uCentre));
    if (mask < 0.02 || uCharAmount < 0.02) discard;

    float ciderA = n(vLocalXZ * 3.8);
    float cinderB = n(vLocalXZ * 8.6 + vec2(3.7, -5.1));
    float cinderSpecks = smoothstep(0.32, 0.78, ciderA * cinderB);
    vec3 col = mix(vec3(0.04, 0.034, 0.03), vec3(0.14, 0.125, 0.115), n(vLocalXZ * 0.45) * 0.4);
    float glow = cinderSpecks * uHotEmbers * (0.68 + 0.32 * sin(uTime * 5.0 + vLocalXZ.x));
    col += vec3(1.0, 0.34, 0.03) * glow * mask;

    gl_FragColor = vec4(col, mask * 0.66);
  }
`;

const WASH_VERT = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xy * 2.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WASH_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uStrength;
  varying vec2 vP;
  void main() {
    float r = length(vP);
    float a = atan(vP.y, vP.x);
    float wob = sin(a * 5.0 + uTime * 1.3) * 0.02 + sin(a * 11.0 - uTime * 2.1) * 0.012;
    float rings = sin((r + wob) * 46.0 - uTime * 9.0) * 0.5 + 0.5;
    float broken = 0.55 + 0.45 * sin(a * 23.0 + r * 30.0 + uTime * 3.0);
    float alpha = pow(rings, 3.0) * broken * smoothstep(0.06, 0.22, r) * (1.0 - smoothstep(0.35, 1.0, r));
    alpha += (1.0 - smoothstep(0.02, 0.12, r)) * 0.35;
    gl_FragColor = vec4(vec3(0.62, 0.70, 0.73), alpha * 0.5 * uStrength);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface CinematicEffectsProps {
  storyRef: React.MutableRefObject<CinematicStoryState>;
  /** Story seconds. */
  elapsedRef: React.MutableRefObject<number>;
  /** Film seconds, for the tanker sequence. */
  filmRef: React.MutableRefObject<number>;
  hoseOriginsRef: React.MutableRefObject<Vector3[]>;
  hoseTargetsRef: React.MutableRefObject<Vector3[]>;
}

export const CinematicEffects: React.FC<CinematicEffectsProps> = ({
  storyRef,
  elapsedRef,
  filmRef,
  hoseOriginsRef,
  hoseTargetsRef,
}) => {
  const { camera, gl, scene } = useThree();
  const groupRef = useRef<Group | null>(null);
  const textures = useMemo(
    () => ({
      smokeTexture: getSmokeSpriteTexture(),
      flameTexture: createFlameSpriteTexture(),
      emberTexture: createEmberSpriteTexture(),
      waterStreakTexture: createWaterStreakTexture(),
      hoseJetTexture: createHoseJetTexture(),
    }),
    []
  );

  const campFlameRef = useRef<InstancedMesh | null>(null);
  const grassIgnitionFlamesRef = useRef<InstancedMesh | null>(null);
  const fireFlamesRef = useRef<InstancedMesh | null>(null);
  const smokePlumeRef = useRef<InstancedMesh | null>(null);
  const emberSparksRef = useRef<InstancedMesh | null>(null);
  const waterDropsRef = useRef<InstancedMesh | null>(null);
  const steamCloudsRef = useRef<InstancedMesh | null>(null);
  const hoseDropsRef = useRef<InstancedMesh | null>(null);
  const washRingsRef = useRef<Mesh | null>(null);
  const wildfireCentre = useMemo(() => new Vector3(WILDFIRE_CENTER_X, 20, WILDFIRE_CENTER_Z), []);
  const heroEmberRef = useRef<InstancedMesh | null>(null);

  const unitPlaneGeo = useMemo(() => new PlaneGeometry(1, 1), []);

  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const terrainSegs = TERRAIN_SEGMENTS[qualityPreset];

  // Subdivided coarse-terrain-conforming scorch mat centered along the real NNW wildfire scar
  const scorchGeo = useMemo(() => {
    const cx = WILDFIRE_CENTER_X;
    const cz = WILDFIRE_CENTER_Z;
    const g = new PlaneGeometry(54, 58, 36, 36);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const wx = cx + pos.getX(i);
      const wz = cz + pos.getZ(i);
      pos.setY(i, sampleCoarseTerrainHeight(wx, wz, terrainSegs) + 0.10);
    }
    g.computeVertexNormals();
    return g;
  }, [terrainSegs]);

  const scorchMat = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: SCORCH_VERT,
        fragmentShader: SCORCH_FRAG,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        uniforms: {
          uCharAmount: { value: 0 },
          uHotEmbers: { value: 0 },
          uTime: { value: 0 },
          uCentre: { value: new Vector2(WILDFIRE_CENTER_X, WILDFIRE_CENTER_Z) },
        },
      }),
    []
  );

  const flameMat = useMemo(
    () =>
      new MeshBasicMaterial({
        map: textures.flameTexture,
        transparent: true,
        opacity: 0.92,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
    [textures]
  );

  const smokeMat = useMemo(
    () =>
      new MeshBasicMaterial({
        map: textures.smokeTexture,
        color: '#44403c',
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    [textures]
  );

  const emberMat = useMemo(
    () =>
      new MeshBasicMaterial({
        map: textures.emberTexture,
        color: '#ff9632',
        transparent: true,
        opacity: 0.96,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    [textures]
  );

  const waterMat = useMemo(
    () =>
      new MeshBasicMaterial({
        map: textures.waterStreakTexture,
        // Unlit, so a bright white read as a solid glowing pillar in the
        // smoky dusk; real dumped water is a grey-blue, see-through sheet.
        color: '#b4c4cf',
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
    [textures]
  );

  const hoseWaterMat = useMemo(
    () =>
      new MeshBasicMaterial({
        map: textures.hoseJetTexture,
        // unlit: keep the jet a translucent grey-blue instead of a glowing white rope
        color: '#bccbd6',
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    [textures]
  );

  const steamMat = useMemo(() => {
    const mat = new MeshBasicMaterial({
      map: textures.smokeTexture,
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    // Instance colour carries opacity, so clouds dissolve instead of shrinking into discs
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#ifdef USE_COLOR\n  diffuseColor.a *= vColor.r;\n#endif'
      );
    };
    mat.customProgramCacheKey = () => 'steam-fade-v1';
    return mat;
  }, [textures]);
  const washMat = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: WASH_VERT,
        fragmentShader: WASH_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uStrength: { value: 0 } },
      }),
    []
  );
  const steamFade = useMemo(() => new Color(), []);

  const dummyMat = useMemo(() => new Matrix4(), []);
  const dummyPos = useMemo(() => new Vector3(), []);
  const dummyQuat = useMemo(() => new Quaternion(), []);
  const rollQuat = useMemo(() => new Quaternion(), []);
  const camInvQuat = useMemo(() => new Quaternion(), []);
  const hoseQuat = useMemo(() => new Quaternion(), []);
  const hoseTangent = useMemo(() => new Vector3(), []);
  const hoseView = useMemo(() => new Vector3(), []);

  // Film over / replay: grass must not stay burned
  useEffect(
    () => () => {
      cinematicGroundBurn.wildfireChar = 0;
      cinematicGroundBurn.grassFireRadius = 0;
    },
    []
  );
  const rotQuatScratch = useMemo(() => new Quaternion(), []);
  const rollAxis = useMemo(() => new Vector3(0, 0, 1), []);
  const dummyScale = useMemo(() => new Vector3(), []);
  const tmpColor = useMemo(() => new Color(), []);

  useEffect(() => {
    return () => {
      scorchGeo.dispose();
    };
  }, [scorchGeo]);

  useEffect(() => {
    return () => {
      unitPlaneGeo.dispose();
      scorchMat.dispose();
      flameMat.dispose();
      smokeMat.dispose();
      emberMat.dispose();
      waterMat.dispose();
      hoseWaterMat.dispose();
      steamMat.dispose();
      washMat.dispose();
      textures.flameTexture.dispose();
      textures.emberTexture.dispose();
      textures.waterStreakTexture.dispose();
      textures.hoseJetTexture.dispose();
    };
  }, [
    unitPlaneGeo,
    scorchMat,
    flameMat,
    smokeMat,
    emberMat,
    waterMat,
    hoseWaterMat,
    steamMat,
    washMat,
    textures.flameTexture,
    textures.emberTexture,
    textures.waterStreakTexture,
    textures.hoseJetTexture,
  ]);

  useFrame(({ clock }) => {
    const story = storyRef.current;
    const t = elapsedRef.current;
    const waveT = clock.elapsedTime;
    dummyQuat.copy(camera.quaternion);

    // 1. Update animated terrain scorch decal
    scorchMat.uniforms.uCharAmount.value = story.wildfireChar;
    cinematicGroundBurn.wildfireChar = story.wildfireChar;
    scorchMat.uniforms.uHotEmbers.value = story.wildfireScale;
    scorchMat.uniforms.uTime.value = waveT;

    // 2. Local Campfire flames & warm firelight
    const cf = campFlameRef.current;
    if (cf) {
      let cCount = 0;
      if (story.campfireLevel > 0.04) {
        const cfScale = story.campfireLevel;
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const rad = i === 0 ? 0 : 0.14;
          const wx = CAMPFIRE_POS[0] + Math.cos(ang) * rad;
          const wz = CAMPFIRE_POS[2] + Math.sin(ang) * rad;
          const wobble = Math.sin(waveT * 8 + i * 1.9) * 0.05 * story.windIntensity;
          const fh = (0.42 + (i % 3) * 0.14) * cfScale * (0.85 + 0.15 * Math.sin(waveT * 11 + i));
          dummyPos.set(wx + wobble, CAMPFIRE_POS[1] + fh * 0.45 + 0.08, wz);
          dummyScale.set(fh * 0.72, fh, 1);
          dummyMat.compose(dummyPos, dummyQuat, dummyScale);
          cf.setMatrixAt(cCount++, dummyMat);
        }
      }
      cf.count = cCount;
      cf.visible = cCount > 0;
      if (cCount > 0) cf.instanceMatrix.needsUpdate = true;
    }
    if (scenePointLights.campLight) {
      scenePointLights.campLight.intensity =
        story.campfireLevel * (1.8 + Math.sin(waveT * 14) * 0.35);
    }

    // 3. Escaping Wind-Blown Hero Ember (crisp glowing coal + trailing spark, no giant blur orb)
    const he = heroEmberRef.current;
    if (he) {
      if (story.emberFlightT > 0 && story.emberFlightT < 1) {
        const ft = story.emberFlightT;
        const wx =
          CAMPFIRE_POS[0] + (EMBER_LANDING_POS[0] - CAMPFIRE_POS[0]) * ft +
          Math.sin(ft * 9.0) * 0.35;
        const wz =
          CAMPFIRE_POS[2] + (EMBER_LANDING_POS[2] - CAMPFIRE_POS[2]) * ft;
        const groundY = sampleTerrainHeight(wx, wz);
        const arc = Math.sin(ft * Math.PI) * 1.45;
        dummyPos.set(wx, groundY + 0.24 + arc, wz);
        dummyScale.set(0.16, 0.12, 1);
        dummyMat.compose(dummyPos, dummyQuat, dummyScale);
        he.setMatrixAt(0, dummyMat);

        const ftTrail = Math.max(0, ft - 0.035);
        const tx =
          CAMPFIRE_POS[0] + (EMBER_LANDING_POS[0] - CAMPFIRE_POS[0]) * ftTrail +
          Math.sin(ftTrail * 9.0) * 0.35;
        const tz =
          CAMPFIRE_POS[2] + (EMBER_LANDING_POS[2] - CAMPFIRE_POS[2]) * ftTrail;
        const tgY = sampleTerrainHeight(tx, tz);
        const tArc = Math.sin(ftTrail * Math.PI) * 1.45;
        dummyPos.set(tx, tgY + 0.22 + tArc, tz);
        dummyScale.set(0.06, 0.05, 1);
        dummyMat.compose(dummyPos, dummyQuat, dummyScale);
        he.setMatrixAt(1, dummyMat);

        he.count = 2;
        he.visible = true;
        he.instanceMatrix.needsUpdate = true;
      } else {
        he.count = 0;
        he.visible = false;
      }
    }

    // 4a. Immediate Dry-Grass Touchdown Ignition Flames around EMBER_LANDING_POS (t >= 23.0s)
    const gf = grassIgnitionFlamesRef.current;
    if (gf) {
      let gCount = 0;
      let burnedRadius = 0;
      if (story.emberLanded && t > 111) {
        // keep the burned ring as the fire front moves on
        burnedRadius = Math.min(13, 2.55 + (t - 111) * 0.55);
      }
      // the ring keeps running outward and goes out once the forest front takes over
      const ringFade = 1 - Math.min(1, Math.max(0, (t - 118) / 9));
      if (story.emberLanded && story.grassFireIntensity > 0.015 && ringFade > 0.02) {
        // A grass fire spreads as a ragged ring: a thin burning perimeter that
        // runs faster downwind, with black stubble left inside. Flames sit on
        // that perimeter in uneven clumps (taller tongues, low licks, gaps)
        // instead of identical sprites laid out in a spiral.
        const inten = story.grassFireIntensity * ringFade;
        const ringR = 0.3 + story.grassFireIntensity * 2.6 + Math.max(0, t - 111) * 0.55;
        burnedRadius = Math.max(burnedRadius, ringR - 0.35);
        const windX = CINEMATIC_WIND.x;
        const windZ = CINEMATIC_WIND.z;
        for (let i = 0; i < GRASS_FIRE_FLAMES; i++) {
          const seedA = Math.sin(i * 12.9898) * 43758.5453;
          const ra = seedA - Math.floor(seedA);
          const seedB = Math.sin(i * 78.233) * 43758.5453;
          const rb = seedB - Math.floor(seedB);
          const ang = (i / GRASS_FIRE_FLAMES) * Math.PI * 2 + (ra - 0.5) * 0.35;
          const dirX = Math.cos(ang);
          const dirZ = Math.sin(ang);
          // downwind side of the ring runs ahead and burns harder
          const downwind = Math.max(0, dirX * windX + dirZ * windZ);
          // tongues and bays: grass never burns in a circle
          const ragged = 0.2 * Math.sin(ang * 2 + 0.7) + 0.14 * Math.sin(ang * 5 + 2.1);
          const rr = ringR * (0.72 + rb * 0.34 + ragged + downwind * 0.45);
          // clumpy flame front: slow noise along the perimeter + flicker
          const clump =
            0.5 + 0.5 * Math.sin(ang * 3.0 + waveT * 0.9 + 1.3) * Math.sin(ang * 5.0 - waveT * 0.6);
          const flicker = 0.72 + 0.28 * Math.sin(waveT * (9.5 + ra * 6) + i * 2.17);
          let fh = (0.22 + clump * 0.75 + downwind * 0.45) * (0.35 + inten * 0.95) * flicker * (0.6 + rb * 0.7);
          if (clump < 0.18 && rb < 0.5) continue; // gaps where the front has gone out
          // the young fire is a small knot of flame, not a ring
          if (ringR < 0.7) fh *= 0.7;
          if (fh < 0.08) continue;
          const gx = EMBER_LANDING_POS[0] + dirX * rr;
          const gz = EMBER_LANDING_POS[2] + dirZ * rr;
          const gy = sampleTerrainHeight(gx, gz);
          const lean = story.windIntensity * fh * 0.18;
          dummyPos.set(gx + lean * windX, gy + fh * 0.4 + 0.02, gz + lean * windZ);
          rollQuat.setFromAxisAngle(rollAxis, (ra - 0.5) * 0.5);
          dummyScale.set(fh * (0.45 + ra * 0.45), fh * (1.0 + rb * 0.35), 1);
          rotQuatScratch.copy(dummyQuat).multiply(rollQuat);
          dummyMat.compose(dummyPos, rotQuatScratch, dummyScale);
          gf.setMatrixAt(gCount++, dummyMat);
        }
      }
      // The first flame stands up where the ember lies
      const first = Math.min(1, Math.max(0, (t - 101.9) / 2.6)) * (1 - Math.min(1, Math.max(0, (t - 106.2) / 2.2)));
      for (let i = 0; story.emberLanded && first > 0.01 && i < FIRST_FLAMES; i++) {
        const r = Math.sqrt(i / FIRST_FLAMES) * 0.34 * first;
        const gx = EMBER_LANDING_POS[0] + Math.cos(i * 2.3999) * r;
        const gz = EMBER_LANDING_POS[2] + Math.sin(i * 2.3999) * r;
        const fh = (0.62 - r * 0.9) * first * (0.78 + 0.22 * Math.sin(waveT * (9 + i) + i * 2.1));
        if (fh < 0.04) continue;
        dummyPos.set(gx + CINEMATIC_WIND.x * fh * 0.14, sampleTerrainHeight(gx, gz) + fh * 0.45 + 0.06, gz + CINEMATIC_WIND.z * fh * 0.14);
        rollQuat.setFromAxisAngle(rollAxis, Math.sin(waveT * 5 + i) * 0.16);
        dummyScale.set(fh * 0.62, fh * 1.15, 1);
        rotQuatScratch.copy(dummyQuat).multiply(rollQuat);
        dummyMat.compose(dummyPos, rotQuatScratch, dummyScale);
        gf.setMatrixAt(gCount++, dummyMat);
      }
      cinematicGroundBurn.grassFireRadius = burnedRadius;
      gf.count = gCount;
      gf.visible = gCount > 0;
      if (gCount > 0) gf.instanceMatrix.needsUpdate = true;
    }

    // 4. Expanding Dry-Grass -> Pine-Canopy Ignition Corridor (Act 4 -> Act 5)
    // Macro wildfire spread across the forest is rendered by real FireRenderer/SmokeSystem!
    const ff = fireFlamesRef.current;
    if (ff) {
      let count = 0;
      if (story.emberLanded && story.wildfireScale > 0.015) {
        const progressThreshold = Math.min(1, Math.max(0, (t - 102.8) / 26.0));
        for (let i = 0; i < FIRE_CLUSTER_NODES.length; i++) {
          const node = FIRE_CLUSTER_NODES[i];
          if (progressThreshold < node.ignitionDelay) continue;
          const since = progressThreshold - node.ignitionDelay;
          // flare up fast, burn while the front passes, then die back to a low smoulder
          const rise = Math.min(1, since * 6.0);
          const burnout = 1 - Math.min(0.82, Math.max(0, (since - 0.16) * 3.2));
          const flicker = 0.82 + 0.18 * Math.sin(waveT * 8.3 + node.phase * 2.1);
          const heightScale =
            node.baseScale * 0.62 * rise * burnout * flicker * (0.25 + story.wildfireScale * 0.85);
          if (heightScale < 0.14) continue;

          const wy = sampleTerrainHeight(node.x, node.z);
          const windTilt = Math.sin(waveT * 6.5 + node.phase) * 0.25 * story.windIntensity;
          dummyPos.set(
            node.x + windTilt + CINEMATIC_WIND.x * story.windIntensity * heightScale * 0.22,
            wy + heightScale * 0.44,
            node.z + CINEMATIC_WIND.z * story.windIntensity * heightScale * 0.22
          );
          dummyScale.set(heightScale * 0.72, heightScale * 1.15, 1);
          dummyMat.compose(dummyPos, dummyQuat, dummyScale);
          ff.setMatrixAt(count++, dummyMat);
        }
      }
      // The patches the ground crew is fighting: burning undergrowth that sinks under the water
      for (let h = 0; h < HOSE_TARGETS.length; h++) {
        const left = hoseTargetFlame(h, t);
        if (left < 0.04) continue;
        for (let i = 0; i < HOSE_FLAMES; i++) {
          const r = Math.sqrt((i + 0.5) / HOSE_FLAMES) * 2.3;
          const fx = HOSE_TARGETS[h][0] + Math.cos(i * 2.3999 + h) * r * 1.25;
          const fz = HOSE_TARGETS[h][1] + Math.sin(i * 2.3999 + h) * r * 0.8;
          const size =
            (1.25 + 1.5 * (1 - r / 2.5) + 0.5 * Math.sin(i * 7.3)) *
            left * (0.84 + 0.16 * Math.sin(waveT * 9.1 + i * 2.7 + h));
          if (size < 0.12) continue;
          dummyPos.set(fx, sampleTerrainHeight(fx, fz) + size * 0.46, fz);
          dummyScale.set(size * 0.72, size * 1.15, 1);
          dummyMat.compose(dummyPos, dummyQuat, dummyScale);
          ff.setMatrixAt(count++, dummyMat);
        }
      }
      ff.count = count;
      ff.visible = count > 0;
      if (count > 0) ff.instanceMatrix.needsUpdate = true;
    }

    if (scenePointLights.fireLight) {
      scenePointLights.fireLight.intensity =
        story.emberLanded
          ? story.wildfireScale * (22 + Math.sin(waveT * 11.3) * 4.5)
          : 0;
    }

    // 5. Buoyant Wind-Sheared Smoke Plumes (from Campfire initially + Wildfire column)
    const sm = smokePlumeRef.current;
    if (sm) {
      smokeMat.opacity = 0.28 * (1 - 0.85 * cinematicSky.fireGlow * Math.min(1, Math.max(0, (camera.position.distanceTo(wildfireCentre) - 70) / 80)));
      let count = 0;
      // Campfire gentle smoke wisps across Scenes 01–04
      if (story.campfireLevel > 0.08) {
        for (let i = 0; i < 8; i++) {
          const cycle = ((waveT * 0.28 + i / 8) % 1);
          const wx = CAMPFIRE_POS[0] + cycle * story.windIntensity * CINEMATIC_WIND.x * 6.5;
          const wz = CAMPFIRE_POS[2] + cycle * story.windIntensity * CINEMATIC_WIND.z * 6.5;
          const wy = CAMPFIRE_POS[1] + 0.5 + cycle * 4.2;
          const sc = (0.55 + cycle * 1.65) * Math.sin(cycle * Math.PI);
          dummyPos.set(wx, wy, wz);
          dummyScale.set(sc, sc, 1);
          dummyMat.compose(dummyPos, dummyQuat, dummyScale);
          sm.setMatrixAt(count++, dummyMat);
        }
      }

      // Act 4 gradual dry-grass smoldering wisps BEFORE flames erupt (100..118s)
      if (story.grassSmolderT > 0.02) {
        for (let i = 0; i < 10 && count < 64; i++) {
          const cycle = ((waveT * 0.34 + i / 10) % 1);
          const ox = Math.sin(i * 2.3) * 0.45 + cycle * story.windIntensity * CINEMATIC_WIND.x * 4.2;
          const oz = Math.cos(i * 1.7) * 0.45 + cycle * story.windIntensity * CINEMATIC_WIND.z * 4.2;
          const wx = EMBER_LANDING_POS[0] + ox;
          const wz = EMBER_LANDING_POS[2] + oz;
          const wy = sampleTerrainHeight(wx, wz) + 0.15 + cycle * 3.6;
          const sc = (0.45 + cycle * 1.45) * story.grassSmolderT * Math.sin(cycle * Math.PI);
          if (sc < 0.08) continue;
          dummyPos.set(wx, wy, wz);
          dummyScale.set(sc * 1.15, sc, 1);
          dummyMat.compose(dummyPos, dummyQuat, dummyScale);
          sm.setMatrixAt(count++, dummyMat);
        }
      }

      // Cohesive billowing wildfire smoke column (activates only after ember lands!)
      if (story.emberLanded && (story.wildfireScale > 0.03 || story.wildfireChar > 0.15)) {
        const smokeWeight = Math.max(story.wildfireScale, story.wildfireChar * 0.5);
        for (let i = 0; i < 46 && count < 64; i++) {
          const cycle = ((waveT * 0.11 + i / 56) % 1);
          const seedA = Math.sin(i * 12.7 + 0.4);
          const seedB = Math.cos(i * 19.3 - 0.8);
          const wx =
            WILDFIRE_CENTER_X +
            seedA * (5.5 + cycle * 15) +
            cycle * story.windIntensity * CINEMATIC_WIND.x * 40;
          const wz =
            WILDFIRE_CENTER_Z +
            seedB * (5.5 + cycle * 15) +
            cycle * story.windIntensity * CINEMATIC_WIND.z * 40;
          const wy =
            sampleTerrainHeight(WILDFIRE_CENTER_X, WILDFIRE_CENTER_Z) +
            1.8 +
            cycle * (26 + smokeWeight * 34);
          const fade = Math.sin(Math.pow(cycle, 0.72) * Math.PI);
          const sc = (10.5 + cycle * 24.0) * smokeWeight * Math.max(0.28, fade);
          dummyPos.set(wx, wy, wz);
          rollQuat.setFromAxisAngle(rollAxis, i * 1.17 + waveT * (i % 2 === 0 ? 0.18 : -0.14));
          rotQuatScratch.copy(dummyQuat).multiply(rollQuat);
          dummyScale.set(sc * 1.15, sc * 0.92, 1);
          dummyMat.compose(dummyPos, rotQuatScratch, dummyScale);
          sm.setMatrixAt(count++, dummyMat);
        }
      }

      sm.count = count;
      sm.visible = count > 0;
      if (count > 0) sm.instanceMatrix.needsUpdate = true;
    }

    // 6. Buoyant Helical Ember Sparks above firefront
    const em = emberSparksRef.current;
    if (em) {
      let count = 0;
      if (story.wildfireScale > 0.08) {
        for (let i = 0; i < 56; i++) {
          const cycle = ((waveT * 0.45 + i / 56) % 1);
          const swirlX = Math.sin(waveT * 3 + i * 2.1) * (2.5 + cycle * 6);
          const wx = WILDFIRE_CENTER_X + swirlX + cycle * story.windIntensity * CINEMATIC_WIND.x * 34;
          const wz = WILDFIRE_CENTER_Z + Math.cos(i * 4.3) * 8 + cycle * story.windIntensity * CINEMATIC_WIND.z * 34;
          const wy =
            sampleTerrainHeight(WILDFIRE_CENTER_X, WILDFIRE_CENTER_Z) +
            1.5 +
            cycle * 28 * story.wildfireScale;
          const sc = (0.35 + (1 - cycle) * 0.45) * story.wildfireScale;
          dummyPos.set(wx, wy, wz);
          dummyScale.set(sc, sc * 1.4, 1);
          dummyMat.compose(dummyPos, dummyQuat, dummyScale);
          em.setMatrixAt(count++, dummyMat);
        }
      }
      em.count = count;
      em.visible = count > 0;
      if (count > 0) em.instanceMatrix.needsUpdate = true;
    }

    // 7. Volumetric Helicopter Water Deluge Cascade (ballistic drop from exact Bambi release valve + strict ground impact expiry)
    const wd = waterDropsRef.current;
    if (wd) {
      let count = 0;
      // Only emit during [162.0..167.2s] active drop & fall tail; strictly 0 outside so empty bucket leaves ZERO suspended water
      if (t >= 162.0 && t <= 167.3) {
        const dropDuration = 3.4;
        for (let i = 0; i < 190; i++) {
          const particleSeed = (i * 0.6180339) % 1;
          const releaseT = 162.0 + particleSeed * dropDuration;
          const age = t - releaseT;
          if (age <= 0 || age >= 2.2) continue;

          // Release position locked to helicopter Bambi valve at exact release timestamp (detached from later flight)
          const released = evaluateBucketPose(releaseT);
          if (!released) continue;
          const [valveX, shackleY, valveZ] = released.pos;
          const valveY = shackleY - BUCKET_HEIGHT;

          const ang = (i * 2.3999) % (Math.PI * 2);
          const radial = Math.sqrt((i % 13) / 12);
          const windDrift = age * story.windIntensity * 2.6;
          // the dumped slug stays compact at first, then breaks into spray
          const spread = (0.35 + age * age * 2.2 + age * 1.6) * radial;
          const wx = valveX + Math.cos(ang) * spread + windDrift * CINEMATIC_WIND.x * 0.85;
          const wz = valveZ + Math.sin(ang) * spread + windDrift * CINEMATIC_WIND.z * 0.85;
          // Free-fall under gravity + initial dump acceleration (~16.5 m/s^2)
          const wy = valveY - age * 2.5 - 0.5 * 14.5 * age * age;
          const groundY = sampleTerrainHeight(wx, wz);
          if (wy <= groundY + 0.35) continue;

          const fallProgress = Math.min(1, age / 1.85);
          const width = 0.7 + fallProgress * 2.3;
          const stretch = 3.4 + fallProgress * 4.6;
          dummyPos.set(wx, wy, wz);
          dummyScale.set(width, stretch, 1);
          dummyMat.compose(dummyPos, dummyQuat, dummyScale);
          wd.setMatrixAt(count++, dummyMat);
        }
      }
      // The full bucket leaves the pool streaming with water
      const drip = bucketDrip(t);
      if (drip > 0.01) {
        for (let i = 0; i < 46; i++) {
          const age = ((waveT * 1.25 + i * 0.618) % 1) * 0.95;
          const was = evaluateBucketPose(t - age * 0.6);
          if (!was) continue;
          const [bx, by, bz] = was.pos;
          const ang = i * 2.3999;
          const r = 0.62 + age * 0.35;
          const wy = by - 1.5 - age * 1.6 - 4.9 * age * age;
          if (t < 160.9 && wy < FALLS_HEAD_POOL[1]) continue;
          dummyPos.set(bx + Math.cos(ang) * r, wy, bz + Math.sin(ang) * r);
          dummyScale.set(0.1 + age * 0.12, (0.5 + age * 1.1) * drip, 1);
          dummyMat.compose(dummyPos, dummyQuat, dummyScale);
          wd.setMatrixAt(count++, dummyMat);
        }
      }
      wd.count = count;
      wd.visible = count > 0;
      if (count > 0) wd.instanceMatrix.needsUpdate = true;
    }

    // 8. Expanding Suppression Steam Clouds on Deluge & Hose Impact
    const st = steamCloudsRef.current;
    if (st) {
      let count = 0;
      if (story.suppressionSteam > 0.03) {
        for (let i = 0; i < 42; i++) {
          const cycle = ((waveT * 0.35 + i / 42) % 1);
          const ang = i * 2.3999;
          const dist = Math.sqrt(i / 42) * 14.0;
          const wx = WILDFIRE_CENTER_X + Math.cos(ang) * dist;
          const wz = WILDFIRE_CENTER_Z + Math.sin(ang) * dist;
          const wy = sampleTerrainHeight(wx, wz) + 2.5 + cycle * 16.5;
          const fade = Math.sin(cycle * Math.PI) * story.suppressionSteam;
          const sc = 8.0 + cycle * 18.0;
          if (fade < 0.02) continue;
          steamFade.setRGB(fade, fade, fade);
          st.setColorAt(count, steamFade);
          dummyPos.set(wx, wy, wz);
          rollQuat.setFromAxisAngle(rollAxis, i * 0.85 - waveT * 0.25);
          dummyScale.set(sc * 1.2, sc * 0.9, 1);
          dummyMat.compose(dummyPos, dummyQuat.clone().multiply(rollQuat), dummyScale);
          st.setMatrixAt(count++, dummyMat);
        }
      }
      // Steam where the hose jets strike
      if (story.hoseStreamLevel > 0.05) {
        for (let i = 0; i < 24; i++) {
          const [hx, hz] = HOSE_TARGETS[i % 3];
          const cycle = (waveT * 0.42 + i * 0.618) % 1;
          const fade = Math.sin(cycle * Math.PI) * story.hoseStreamLevel * 0.85;
          if (fade < 0.02) continue;
          const wx = hx + Math.sin(i * 4.1) * 1.3 + cycle * 1.6 * CINEMATIC_WIND.x;
          const wz = hz + Math.cos(i * 2.9) * 1.3 + cycle * 1.6 * CINEMATIC_WIND.z;
          steamFade.setRGB(fade, fade, fade);
          st.setColorAt(count, steamFade);
          dummyPos.set(wx, sampleTerrainHeight(wx, wz) + 0.5 + cycle * 5.5, wz);
          const sc = 1.6 + cycle * 4.4;
          rollQuat.setFromAxisAngle(rollAxis, i * 0.9 + waveT * 0.2);
          rotQuatScratch.copy(dummyQuat).multiply(rollQuat);
          dummyScale.set(sc, sc, 1);
          dummyMat.compose(dummyPos, rotQuatScratch, dummyScale);
          st.setMatrixAt(count++, dummyMat);
        }
      }
      // Rotor wash tears spray off the pool above the falls
      const wash = headPoolWash(t);
      if (wash > 0.01) {
        for (let i = 0; i < 44; i++) {
          const cycle = (waveT * 0.9 + i * 0.618) % 1;
          const ang = i * 2.3999 + cycle * 0.5;
          const r = 3.2 + cycle * 8.5;
          const fade = Math.sin(cycle * Math.PI) * wash * 0.6;
          if (fade < 0.02) continue;
          steamFade.setRGB(fade, fade, fade);
          st.setColorAt(count, steamFade);
          dummyPos.set(
            FALLS_HEAD_POOL[0] + Math.cos(ang) * r,
            FALLS_HEAD_POOL[1] + 0.25 + cycle * 0.9,
            FALLS_HEAD_POOL[2] + Math.sin(ang) * r
          );
          dummyScale.set(1.6 + cycle * 3.4, 0.7 + cycle * 1.5, 1);
          dummyMat.compose(dummyPos, dummyQuat, dummyScale);
          st.setMatrixAt(count++, dummyMat);
        }
      }
      const pool = washRingsRef.current;
      if (pool) {
        pool.visible = wash > 0.01;
        washMat.uniforms.uStrength.value = wash;
        washMat.uniforms.uTime.value = waveT;
      }
      st.count = count;
      st.visible = count > 0;
      if (count > 0) st.instanceMatrix.needsUpdate = true;
      if (st.instanceColor) st.instanceColor.needsUpdate = true;
    }

    // 9. Ground Crew Parabolic Water Hose Jet Streams (Scene 07: 36.6s - 40.8s)
    const hd = hoseDropsRef.current;
    camInvQuat.copy(camera.quaternion).invert();
    if (hd) {
      let count = 0;
      const origins = hoseOriginsRef.current;
      const targets = hoseTargetsRef.current;
      if (story.hoseStreamLevel > 0.05 && origins.length > 0 && targets.length > 0) {
        for (let hIdx = 0; hIdx < origins.length && hIdx < targets.length; hIdx++) {
          const orig = origins[hIdx];
          const tgt = targets[hIdx];
          // A hose jet is one continuous rope of water that only frays into
          // spray near the end: overlapping streaks aligned with the arc,
          // instead of a string of separate round blobs.
          const segs = 72;
          const dxh = tgt.x - orig.x;
          const dyh = tgt.y - orig.y;
          const dzh = tgt.z - orig.z;
          const arcLen = Math.hypot(dxh, dyh, dzh) + 2;
          for (let p = 0; p < segs; p++) {
            const s = Math.min(1, (p + ((waveT * 3.0 + hIdx * 0.37) % 1)) / segs);
            const fray = s * s;
            const jitter = Math.sin(p * 3.1 + waveT * 9) * 0.22 * fray;
            const wx = orig.x + dxh * s + jitter;
            const wz = orig.z + dzh * s + Math.cos(p * 2.7 + waveT * 8) * 0.22 * fray;
            const arcLift = Math.sin(s * Math.PI) * 2.8;
            const wy = orig.y + dyh * s + arcLift;
            // Direction of the arc on screen, perspective included: without it a
            // jet passing close to the lens breaks up into crosswise dashes
            hoseTangent.set(dxh, dyh + Math.cos(s * Math.PI) * Math.PI * 2.8, dzh);
            hoseTangent.applyQuaternion(camInvQuat);
            hoseView.set(wx, wy, wz).sub(camera.position).applyQuaternion(camInvQuat);
            const depth = Math.max(0.3, -hoseView.z);
            const sx = hoseTangent.x + (hoseView.x * hoseTangent.z) / depth;
            const sy = hoseTangent.y + (hoseView.y * hoseTangent.z) / depth;
            const ang = Math.atan2(sy, sx) - Math.PI / 2;
            rollQuat.setFromAxisAngle(rollAxis, ang);
            const width = (0.11 + fray * 0.75) * story.hoseStreamLevel;
            const segLen = (Math.max(Math.hypot(sx, sy), arcLen * 0.12) / segs) * 3.2 * story.hoseStreamLevel;
            dummyPos.set(wx, wy, wz);
            dummyScale.set(width, segLen + fray * 0.6, 1);
            hoseQuat.copy(dummyQuat).multiply(rollQuat);
            dummyMat.compose(dummyPos, hoseQuat, dummyScale);
            hd.setMatrixAt(count++, dummyMat);
          }
        }
      }
      hd.count = count;
      hd.visible = count > 0;
      if (count > 0) hd.instanceMatrix.needsUpdate = true;
    }
    void tmpColor;
  });

  useEffect(() => {
    let cancelled = false;
    const grp = groupRef.current;
    if (!grp) return;
    grp.visible = false;
    void compileObjectAsync(gl, grp, camera, scene).then(() => {
      if (!cancelled && groupRef.current) {
        groupRef.current.visible = true;
      }
    });
    return () => {
      cancelled = true;
      if (scenePointLights.campLight) scenePointLights.campLight.intensity = 0;
      if (scenePointLights.fireLight) scenePointLights.fireLight.intensity = 0;
    };
  }, [gl, camera, scene]);

  return (
    <group ref={groupRef} visible={false} name="cinematic-story-effects">
      <BurningLimbs
        elapsedRef={elapsedRef}
        flameTexture={textures.flameTexture}
        emberTexture={textures.emberTexture}
      />
      <WildfireSmoke elapsedRef={elapsedRef} />
      <Tanker filmRef={filmRef} />
      {/* Terrain-hugging dynamic charred burn patch under expanding wildfire */}
      <mesh position={[WILDFIRE_CENTER_X, 0, WILDFIRE_CENTER_Z]} geometry={scorchGeo} material={scorchMat} />

      {/* Campfire flames */}
      <instancedMesh
        ref={campFlameRef}
        args={[unitPlaneGeo, flameMat, 8]}
        frustumCulled={false}
      />

      {/* Escaping wind-blown hero ember */}
      <instancedMesh
        ref={heroEmberRef}
        args={[unitPlaneGeo, emberMat, 2]}
        frustumCulled={false}
      />

      {/* Immediate dry-grass touchdown flames */}
      <instancedMesh
        ref={grassIgnitionFlamesRef}
        args={[unitPlaneGeo, flameMat, GRASS_FIRE_FLAMES + FIRST_FLAMES]}
        frustumCulled={false}
      />

      {/* Expanding wildfire flames */}
      <instancedMesh
        ref={fireFlamesRef}
        args={[unitPlaneGeo, flameMat, 64 + HOSE_FLAMES * 3]}
        frustumCulled={false}
      />

      {/* Billowing smoke plume column */}
      <instancedMesh
        ref={smokePlumeRef}
        args={[unitPlaneGeo, smokeMat, 64]}
        frustumCulled={false}
      />

      {/* Buoyant wildfire ember sparks */}
      <instancedMesh
        ref={emberSparksRef}
        args={[unitPlaneGeo, emberMat, 64]}
        frustumCulled={false}
      />

      {/* Volumetric Helicopter water drop curtain */}
      <instancedMesh
        ref={waterDropsRef}
        args={[unitPlaneGeo, waterMat, 240]}
        frustumCulled={false}
      />

      {/* Ripples pushed outward by the rotor wash on the pool above the falls */}
      <mesh
        ref={washRingsRef}
        position={[FALLS_HEAD_POOL[0], FALLS_HEAD_POOL[1] + 0.1, FALLS_HEAD_POOL[2]]}
        rotation-x={-Math.PI / 2}
        scale={30}
        geometry={unitPlaneGeo}
        material={washMat}
        renderOrder={2}
        visible={false}
      />

      {/* Suppression steam clouds */}
      <instancedMesh
        ref={steamCloudsRef}
        args={[unitPlaneGeo, steamMat, 112]}
        frustumCulled={false}
      />

      {/* Ground firefighter hose water streams */}
      <instancedMesh
        ref={hoseDropsRef}
        args={[unitPlaneGeo, hoseWaterMat, 240]}
        frustumCulled={false}
      />
    </group>
  );
};

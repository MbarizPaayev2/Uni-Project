'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BackSide,
  Color,
  DataTexture,
  DirectionalLight,
  HemisphereLight,
  EquirectangularReflectionMapping,
  LinearFilter,
  Mesh,
  PMREMGenerator,
  RGBAFormat,
  ShaderMaterial,
  SRGBColorSpace,
  UnsignedByteType,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { useForestInitStore } from '@/store/forestInitStore';
import { useSimulationStore } from '@/store/simulationStore';
import { cinematicSky } from '@/r3f/cinematic/cinematicSky';
import { cinematicLook } from '@/r3f/cinematic/cinematicLook';
import { compileObjectAsync } from './asyncShaderCompile';

const pmremTargetCache = new WeakMap<WebGLRenderer, WebGLRenderTarget>();

export function disposeCachedPMREM(gl: WebGLRenderer): void {
  const cached = pmremTargetCache.get(gl);
  if (cached) {
    cached.dispose();
    pmremTargetCache.delete(gl);
  }
}

// Afternoon mountain sky dome shader with soft solar scatter halo (no external HDR required)
const SKY_VERTEX_SHADER = `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = `
  uniform float uOpen; // film only: a clear midday sky instead of the deep one
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundHazeColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunGlowColor;
  uniform vec3 uFire; // direction x, z and strength of the wildfire glow
  varying vec3 vWorldDir;

  float skyHash(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
  }
  float skyNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), f.x),
      mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = dir.y;

    vec3 col;
    if (h >= 0.0) {
      float t1 = smoothstep(0.0, 0.22, h);
      float t2 = smoothstep(0.18, 0.85, h);
      col = mix(uHorizonColor, uMidColor, t1);
      col = mix(col, uZenithColor, t2);
    } else {
      col = mix(uHorizonColor, uGroundHazeColor, smoothstep(0.0, -0.25, h));
    }

    // Broad warm atmospheric scatter around low afternoon sun
    float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
    col += uSunGlowColor * pow(sunDot, 12.0) * 0.26;
    col += vec3(1.0, 0.94, 0.82) * pow(sunDot, 180.0) * 0.55;

    // Wildfire: the sky behind it burns orange between banks of smoke
    if (uFire.z > 0.001 && h > -0.1) {
      float side = dot(normalize(dir.xz + 1e-5), uFire.xy);
      float w = uFire.z * smoothstep(0.15, 0.95, side) * (1.0 - smoothstep(0.12, 0.62, h));
      vec2 q = vec2(dot(dir.xz, vec2(-uFire.y, uFire.x)) * 4.0 + 3.0, h * 7.5);
      q += vec2(skyNoise(q * 1.7 + 11.0), skyNoise(q * 1.7 + 27.0)) * 0.9;
      float c = skyNoise(q) * 0.42 + skyNoise(q * 2.1 + 5.0) * 0.27 + skyNoise(q * 4.6 + 9.0) * 0.18 + skyNoise(q * 10.3 + 2.0) * 0.13;
      vec3 blaze = mix(vec3(0.62, 0.17, 0.035), vec3(1.05, 0.55, 0.15), smoothstep(0.35, 0.75, c));
      vec3 bank = vec3(0.17, 0.135, 0.12);
      col = mix(col, mix(bank, blaze, smoothstep(0.30, 0.62, c + 0.10 - h * 0.25)), w * 0.92);
    }

    col = mix(col, pow(max(col, 0.0), vec3(0.66, 0.6, 0.55)), uOpen);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const SUN_OFFSET: [number, number, number] = [220, 145, -140];
const SHADOW_HALF_EXTENT = 310;
const BASE_EXPOSURE = 1.14;

function smoothstepJS(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Generates a tiny 64x32 equirectangular DataTexture matching SKY_FRAGMENT_SHADER
 * in < 0.5 ms so PMREMGenerator.fromEquirectangular avoids compiling & rendering
 * a full offscreen Scene on the main thread.
 */
function createSkyEquirectangularTexture(): DataTexture {
  const width = 64;
  const height = 32;
  const data = new Uint8Array(width * height * 4);

  const zenith = new Color('#3d5e75');
  const mid = new Color('#6f8f9e');
  const horizon = new Color('#bdb090');
  const groundHaze = new Color('#485a47');
  const sunGlow = new Color('#ffd194');
  const sunDir = new Vector3(...SUN_OFFSET).normalize();
  const dir = new Vector3();
  const col = new Color();

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const lat = (v - 0.5) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const lon = (u - 0.5) * Math.PI * 2;
      dir.set(cosLat * Math.cos(lon), sinLat, cosLat * Math.sin(lon)).normalize();

      const h = dir.y;
      if (h >= 0) {
        const t1 = smoothstepJS(0.0, 0.22, h);
        const t2 = smoothstepJS(0.18, 0.85, h);
        col.copy(horizon).lerp(mid, t1).lerp(zenith, t2);
      } else {
        col.copy(horizon).lerp(groundHaze, smoothstepJS(0.0, -0.25, h));
      }

      const sunDot = Math.max(0, dir.dot(sunDir));
      const halo = Math.pow(sunDot, 12.0) * 0.26;
      const disc = Math.pow(sunDot, 180.0) * 0.55;
      col.r = Math.min(1, col.r + sunGlow.r * halo + disc);
      col.g = Math.min(1, col.g + sunGlow.g * halo + 0.94 * disc);
      col.b = Math.min(1, col.b + sunGlow.b * halo + 0.82 * disc);
      col.convertLinearToSRGB();

      const idx = (y * width + x) * 4;
      data[idx] = Math.round(col.r * 255);
      data[idx + 1] = Math.round(col.g * 255);
      data[idx + 2] = Math.round(col.b * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  tex.mapping = EquirectangularReflectionMapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearFilter;
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const ForestAtmosphere: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const { gl, scene, camera } = useThree();

  const sunLightRef = useRef<DirectionalLight | null>(null);
  const hemiRef = useRef<HemisphereLight | null>(null);
  const skyMeshRef = useRef<Mesh | null>(null);
  const lastShadowFocusRef = useRef(new Vector3(99999, 0, 99999));
  const lookDirScratch = useMemo(() => new Vector3(), []);
  const focusScratch = useMemo(() => new Vector3(), []);

  const skyMaterial = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: BackSide,
      depthWrite: false,
      uniforms: {
        uOpen: { value: 0 },
        uZenithColor: { value: new Color('#3d5e75') },
        uMidColor: { value: new Color('#6f8f9e') },
        uHorizonColor: { value: new Color('#bdb090') },
        uGroundHazeColor: { value: new Color('#485a47') },
        uSunDir: { value: new Vector3(...SUN_OFFSET).normalize() },
        uSunGlowColor: { value: new Color('#ffd194') },
        uFire: { value: new Vector3(0, -1, 0) },
      },
    });
  }, []);

  // Wait 2 rAFs so Frame 1 finishes before queueing shader compiles onto ANGLE, then
  // precompile PMREM shaders while Worker runs (~1.1s), eliminating GetProgramiv stalls.
  useEffect(() => {
    const existing = pmremTargetCache.get(gl);
    if (existing) {
      scene.environment = existing.texture;
      scene.environmentIntensity =
        useSimulationStore.getState().qualityPreset === 'low' ? 0.36 : 0.56;
      useForestInitStore.getState().markSubsystemReady('envReady');
      return;
    }

    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let pmrem: PMREMGenerator | null = null;

    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (cancelled) return;
        const already0 = pmremTargetCache.get(gl);
        if (already0) {
          scene.environment = already0.texture;
          scene.environmentIntensity =
            useSimulationStore.getState().qualityPreset === 'low' ? 0.36 : 0.56;
          useForestInitStore.getState().markSubsystemReady('envReady');
          return;
        }

        try {
          pmrem = new PMREMGenerator(gl);
          pmrem.compileEquirectangularShader();
        } catch {
          useForestInitStore.getState().markSubsystemReady('envReady');
          return;
        }

        timerId = setTimeout(() => {
          if (cancelled) {
            pmrem?.dispose();
            pmrem = null;
            return;
          }
          const already = pmremTargetCache.get(gl);
          if (already) {
            scene.environment = already.texture;
            scene.environmentIntensity =
              useSimulationStore.getState().qualityPreset === 'low' ? 0.36 : 0.56;
            pmrem?.dispose();
            pmrem = null;
            useForestInitStore.getState().markSubsystemReady('envReady');
            return;
          }

          const skyDataTex = createSkyEquirectangularTexture();
          const rt = pmrem!.fromEquirectangular(skyDataTex);
          pmremTargetCache.set(gl, rt);

          scene.environment = rt.texture;
          scene.environmentIntensity =
            useSimulationStore.getState().qualityPreset === 'low' ? 0.36 : 0.56;

          skyDataTex.dispose();
          pmrem?.dispose();
          pmrem = null;
          useForestInitStore.getState().markSubsystemReady('envReady');
        }, 650);
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (timerId !== null) clearTimeout(timerId);
      pmrem?.dispose();
      pmrem = null;
    };
  }, [gl, scene]);

  useEffect(() => {
    if (scene.environment) {
      scene.environmentIntensity = qualityPreset === 'low' ? 0.36 : 0.56;
    }
  }, [scene, qualityPreset]);

  useEffect(() => {
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const mesh = skyMeshRef.current;
        if (cancelled || !mesh) return;
        void compileObjectAsync(gl, mesh, camera, scene).then(() => {
          if (!cancelled && skyMeshRef.current) {
            skyMeshRef.current.visible = true;
          }
        });
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [gl, camera, scene, skyMaterial]);

  useEffect(() => {
    return () => {
      skyMaterial.dispose();
    };
  }, [skyMaterial]);

  const shadowMapSize =
    qualityPreset === 'high' ? 2048 : qualityPreset === 'medium' ? 1024 : 512;
  const castShadows = qualityPreset !== 'low';
  const sunBase = castShadows ? 3.45 : 1.55;
  const hemiBase = castShadows ? 0.88 : 0.58;

  useEffect(() => {
    const light = sunLightRef.current;
    if (light) {
      light.shadow.mapSize.set(shadowMapSize, shadowMapSize);
      if (light.shadow.map) {
        light.shadow.map.dispose();
        light.shadow.map = null;
      }
      light.shadow.camera.updateProjectionMatrix();
      light.shadow.needsUpdate = true;
    }
    gl.shadowMap.enabled = castShadows;
    gl.shadowMap.needsUpdate = true;
    lastShadowFocusRef.current.set(99999, 0, 99999);
  }, [gl, castShadows, shadowMapSize]);

  useEffect(() => {
    const light = sunLightRef.current;
    return () => {
      if (light?.shadow.map) {
        light.shadow.map.dispose();
        light.shadow.map = null;
      }
    };
  }, []);

  // Attach shadow light target to scene & update smoothly with quantized texel snapping
  useEffect(() => {
    const light = sunLightRef.current;
    if (!light) return;
    scene.add(light.target);
    lastShadowFocusRef.current.set(99999, 0, 99999);
    return () => {
      scene.remove(light.target);
    };
  }, [scene]);

  useFrame(() => {
    skyMaterial.uniforms.uFire.value.set(cinematicSky.dirX, cinematicSky.dirZ, cinematicSky.fireGlow);
    const light = sunLightRef.current;
    // Light and exposure belong to the film while it runs, to the simulation afterwards
    const look = cinematicLook.active ? cinematicLook.look : null;
    gl.toneMappingExposure = look ? look.exposure : BASE_EXPOSURE;
    skyMaterial.uniforms.uOpen.value = look ? look.lift : 0;
    if (hemiRef.current) hemiRef.current.intensity = hemiBase * (look ? look.sky : 1);
    if (light) light.intensity = sunBase * (look ? look.sun : 1);
    if (!light || !castShadows) return;

    camera.getWorldDirection(lookDirScratch);
    // Project focus ~110m ahead of camera within world bounds
    focusScratch.set(
      Math.max(-900, Math.min(900, camera.position.x + lookDirScratch.x * 110)),
      0,
      Math.max(-900, Math.min(900, camera.position.z + lookDirScratch.z * 110))
    );

    if (
      Math.abs(focusScratch.x - lastShadowFocusRef.current.x) < 24 &&
      Math.abs(focusScratch.z - lastShadowFocusRef.current.z) < 24
    ) {
      return;
    }

    // Texel-snap focus to prevent directional shadow edge shimmer
    const texelSize = (SHADOW_HALF_EXTENT * 2) / shadowMapSize;
    const snappedX = Math.round(focusScratch.x / texelSize) * texelSize;
    const snappedZ = Math.round(focusScratch.z / texelSize) * texelSize;

    lastShadowFocusRef.current.set(snappedX, 0, snappedZ);
    light.target.position.set(snappedX, 0, snappedZ);
    light.target.updateMatrixWorld();
    light.position.set(
      snappedX + SUN_OFFSET[0],
      SUN_OFFSET[1],
      snappedZ + SUN_OFFSET[2]
    );
  });

  return (
    <group name="forest-atmosphere">
      {/* Distance Fog matched smoothly to sunlit mountain valley haze */}
      <color attach="background" args={['#526455']} />
      <fogExp2 attach="fog" color="#5c6d5c" density={0.00066} />

      {/* Sky Dome */}
      <mesh ref={skyMeshRef} visible={false} material={skyMaterial} scale={2600} frustumCulled={false}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>

      {/* Hemisphere Fill: cool mountain sky above, forest floor bounce below */}
      {/* Without shadow maps (low preset) nothing blocks the sun under the
          canopy, so the forest floor lit up flat and far too bright. The
          shadowless preset gets a weaker sun and sky fill instead, which
          approximates the canopy occlusion the shadow map would provide. */}
      <hemisphereLight ref={hemiRef} args={['#a9c6d8', '#33432a', hemiBase]} />

      {/* Subtle Ambient Fill so dense canopy interiors stay textured rather than pitch black */}
      <ambientLight intensity={castShadows ? 0.3 : 0.26} color="#40523e" />

      {/* Focus-Tracking Afternoon Directional Sunlight Shadow Caster */}
      <directionalLight
        ref={sunLightRef}
        position={SUN_OFFSET}
        intensity={sunBase}
        color="#ffdca8"
        castShadow={castShadows}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-near={10}
        shadow-camera-far={950}
        shadow-camera-left={-SHADOW_HALF_EXTENT}
        shadow-camera-right={SHADOW_HALF_EXTENT}
        shadow-camera-top={SHADOW_HALF_EXTENT}
        shadow-camera-bottom={-SHADOW_HALF_EXTENT}
        shadow-bias={-0.0004}
        shadow-normalBias={0.045}
      />
    </group>
  );
};

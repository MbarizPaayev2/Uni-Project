'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BackSide,
  Color,
  DirectionalLight,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { useCinematicStore } from '@/store/cinematicStore';
import { useSimulationStore } from '@/store/simulationStore';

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
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundHazeColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunGlowColor;
  varying vec3 vWorldDir;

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

    gl_FragColor = vec4(col, 1.0);
  }
`;

const SUN_OFFSET: [number, number, number] = [220, 145, -140];
const SHADOW_HALF_EXTENT = 310;

export const ForestAtmosphere: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const { gl, scene, camera } = useThree();

  const sunLightRef = useRef<DirectionalLight | null>(null);
  const lastShadowFocusRef = useRef(new Vector3(99999, 0, 99999));
  const shadowFrameRef = useRef(0);
  const lookDirScratch = useMemo(() => new Vector3(), []);
  const focusScratch = useMemo(() => new Vector3(), []);

  const skyMaterial = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: BackSide,
      depthWrite: false,
      uniforms: {
        uZenithColor: { value: new Color('#3d5e75') },
        uMidColor: { value: new Color('#6f8f9e') },
        uHorizonColor: { value: new Color('#bdb090') },
        uGroundHazeColor: { value: new Color('#485a47') },
        uSunDir: { value: new Vector3(...SUN_OFFSET).normalize() },
        uSunGlowColor: { value: new Color('#ffd194') },
      },
    });
  }, []);

  // Generate subtle image-based environment lighting directly from the procedural sky
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();

    const envScene = new Scene();
    const envSkyGeo = new SphereGeometry(10, 16, 12);
    const envMat = skyMaterial.clone();
    const envDome = new Mesh(envSkyGeo, envMat);
    envScene.add(envDome);
    envScene.background = new Color('#5d777d');

    const rt = pmrem.fromScene(envScene, 0.04);
    const prevEnv = scene.environment;
    scene.environment = rt.texture;
    scene.environmentIntensity = qualityPreset === 'low' ? 0.36 : 0.56;

    return () => {
      scene.environment = prevEnv;
      rt.dispose();
      envSkyGeo.dispose();
      envMat.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, skyMaterial, qualityPreset]);

  useEffect(() => {
    return () => {
      skyMaterial.dispose();
    };
  }, [skyMaterial]);

  const shadowMapSize =
    qualityPreset === 'high' ? 2048 : qualityPreset === 'medium' ? 1024 : 512;
  const castShadows = qualityPreset !== 'low';

  useEffect(() => {
    gl.shadowMap.enabled = castShadows;
    // PERF: shadow map is re-rendered on demand (see useFrame) instead of
    // every frame — the forest's casters are static outside the intro.
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
  }, [gl, castShadows]);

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
    const light = sunLightRef.current;
    if (!light || !castShadows) return;

    // Moving casters (intro characters/vehicles, helicopter) need fresh
    // shadows every frame; otherwise refresh ~every 4th frame.
    shadowFrameRef.current = (shadowFrameRef.current + 1) % 4;
    if (useCinematicStore.getState().status === 'PLAYING' || shadowFrameRef.current === 0) {
      gl.shadowMap.needsUpdate = true;
    }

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
    gl.shadowMap.needsUpdate = true;
  });

  return (
    <group name="forest-atmosphere">
      {/* Distance Fog matched smoothly to sunlit mountain valley haze */}
      <color attach="background" args={['#526455']} />
      <fogExp2 attach="fog" color="#5c6d5c" density={0.00066} />

      {/* Sky Dome */}
      <mesh material={skyMaterial} scale={2600} frustumCulled={false}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>

      {/* Hemisphere Fill: cool mountain sky above, forest floor bounce below */}
      <hemisphereLight args={['#b5d3e6', '#3d4f32', 0.94]} />

      {/* Subtle Ambient Fill so dense canopy interiors stay textured rather than pitch black */}
      <ambientLight intensity={0.34} color="#445843" />

      {/* Focus-Tracking Afternoon Directional Sunlight Shadow Caster */}
      <directionalLight
        ref={sunLightRef}
        position={SUN_OFFSET}
        intensity={3.55}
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

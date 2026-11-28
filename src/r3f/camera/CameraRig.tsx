'use client';

import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Vector3 } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { useSimulationStore } from '@/store/simulationStore';

export interface CameraRigProps {
  enableOrbitControls: boolean;
  enableZoom: boolean;
}

// Scenic foreground clearing vista overlooking dense forested hills & distant ridges
export const DEFAULT_CAMERA_POSITION: [number, number, number] = [
  -14,
  sampleTerrainHeight(-14, 134) + 15,
  134,
];

export const DEFAULT_CAMERA_TARGET: [number, number, number] = [
  10,
  sampleTerrainHeight(10, -48) + 9,
  -48,
];

export const CameraRig: React.FC<CameraRigProps> = ({
  enableOrbitControls,
  enableZoom,
}) => {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const reducedMotion = useReducedMotion();
  const initializedRef = useRef(false);
  const persistedTargetRef = useRef(new Vector3(...DEFAULT_CAMERA_TARGET));
  const cameraFocus = useSimulationStore((s) => s.cameraFocus);
  const lastFocusNonceRef = useRef(0);
  const focusAnimRef = useRef<{
    startPos: Vector3;
    startTarget: Vector3;
    endPos: Vector3;
    endTarget: Vector3;
    progress: number;
  } | null>(null);

  // Set initial cinematic framing once on mount
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    camera.position.set(...DEFAULT_CAMERA_POSITION);
    camera.lookAt(persistedTargetRef.current);
  }, [camera]);

  // Smoothly transition camera whenever scenario / UI requests sector focus
  useEffect(() => {
    if (!cameraFocus || cameraFocus.nonce === lastFocusNonceRef.current) return;
    lastFocusNonceRef.current = cameraFocus.nonce;

    const endPos = new Vector3(...cameraFocus.position);
    const endTarget = new Vector3(...cameraFocus.target);

    if (reducedMotion) {
      camera.position.copy(endPos);
      persistedTargetRef.current.copy(endTarget);
      if (controlsRef.current) {
        controlsRef.current.target.copy(endTarget);
        controlsRef.current.update();
      } else {
        camera.lookAt(endTarget);
      }
      focusAnimRef.current = null;
      return;
    }

    focusAnimRef.current = {
      startPos: camera.position.clone(),
      startTarget: persistedTargetRef.current.clone(),
      endPos,
      endTarget,
      progress: 0,
    };
  }, [cameraFocus, camera, reducedMotion]);

  // Restore last orbited target cleanly whenever OrbitControls mounts
  useEffect(() => {
    const controls = controlsRef.current;
    if (enableOrbitControls && controls) {
      controls.target.copy(persistedTargetRef.current);
      controls.update();
    }
  }, [enableOrbitControls]);

  // Prevent camera clipping below terrain floor & advance smooth non-blocking focus glides
  useFrame((_, delta) => {
    const anim = focusAnimRef.current;
    if (anim) {
      anim.progress = Math.min(1, anim.progress + Math.min(0.06, delta) / 0.85);
      const t = 1 - Math.pow(1 - anim.progress, 3);
      camera.position.lerpVectors(anim.startPos, anim.endPos, t);
      persistedTargetRef.current.lerpVectors(anim.startTarget, anim.endTarget, t);
      if (controlsRef.current) {
        controlsRef.current.target.copy(persistedTargetRef.current);
        controlsRef.current.update();
      } else {
        camera.lookAt(persistedTargetRef.current);
      }
      if (anim.progress >= 1) {
        focusAnimRef.current = null;
      }
    }

    const floorY = sampleTerrainHeight(camera.position.x, camera.position.z);
    const minY = floorY + 4.5;
    if (camera.position.y < minY) {
      camera.position.y = minY;
    }
    if (controlsRef.current && !focusAnimRef.current) {
      persistedTargetRef.current.copy(controlsRef.current.target);
    }
  });

  if (!enableOrbitControls) return null;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      onStart={() => {
        focusAnimRef.current = null;
      }}
      minPolarAngle={Math.PI / 11}
      maxPolarAngle={(Math.PI * 66) / 180}
      minDistance={28}
      maxDistance={920}
      enableZoom={enableZoom}
      enablePan={enableZoom}
      enableDamping={!reducedMotion}
      dampingFactor={0.055}
      panSpeed={0.65}
      rotateSpeed={0.55}
    />
  );
};

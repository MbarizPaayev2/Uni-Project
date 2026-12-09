'use client';

import React, { Component, Suspense, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { ACESFilmicToneMapping, PCFSoftShadowMap } from 'three';
import { useSimulationStore } from '@/store/simulationStore';
import { ForestEnvironment } from '@/r3f/environment/ForestEnvironment';
import { FireSimulationVisuals } from '@/r3f/fire/FireSimulationVisuals';
import { CinematicDirector } from '@/r3f/cinematic/CinematicDirector';
import { ScenarioVisuals3D } from '@/r3f/scenarios/ScenarioVisuals3D';
import { PersistentCinematicLights } from '@/r3f/cinematic/PersistentCinematicLights';
import { ShaderWarmup } from '@/r3f/ShaderWarmup';
import {
  CameraRig,
  DEFAULT_CAMERA_POSITION,
} from '@/r3f/camera/CameraRig';

// ─── Lazy-loaded Dev Performance Monitor ───────────────────────
const LazyPerf =
  process.env.NODE_ENV === 'development'
    ? React.lazy(() =>
        import('r3f-perf').then((mod) => ({ default: mod.Perf }))
      )
    : null;

// ─── WebGL Error Boundary ──────────────────────────────────────
interface CanvasErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  CanvasErrorBoundaryState
> {
  state: CanvasErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): CanvasErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

// ─── Props ─────────────────────────────────────────────────────
export interface SceneCanvasProps {
  /**
   * Optional additional 3D children (e.g. Phase 5 fire particles/overlays)
   * rendered alongside the Phase 4 ForestEnvironment.
   */
  children?: React.ReactNode;
  className?: string;
  enableOrbitControls?: boolean;
  /** Disabled outside active Simulation orbit mode to prevent scroll-hijacking */
  enableZoom?: boolean;
}

// ─── WebGL Unavailable / Lost Fallback ─────────────────────────
function WebGLFallback() {
  return (
    <div
      className="w-full h-full bg-forest-950 flex items-center justify-center p-6 text-center"
      style={{
        background:
          'radial-gradient(ellipse 90% 60% at 60% 25%, rgba(232,93,4,0.09) 0%, #0a1a0d 75%)',
      }}
    >
      <div className="max-w-md rounded-card border border-forest-700 bg-forest-900/90 p-5">
        <p className="text-body text-text-primary font-semibold mb-1">
          3D mühit bu cihazda göstərilə bilmədi
        </p>
        <p className="text-label text-text-secondary">
          WebGL dəstəyi deaktivdir və ya qrafik kontekst dayandırılıb.
        </p>
      </div>
    </div>
  );
}

// ─── R3F Scene Canvas ─────────────────────────────────────────
// Hosts the Phase 4 ForestEnvironment + CameraRig and exposes a clean
// compositional slot (`children`) for Phase 5 fire simulation layers.
export function SceneCanvas({
  children,
  className = 'w-full h-full',
  enableOrbitControls = false,
  enableZoom = false,
}: SceneCanvasProps) {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const [contextLost, setContextLost] = useState(false);
  // Start FPS monitoring only after the initial asset/shader loading spike
  const [monitorReady, setMonitorReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setMonitorReady(true), 8000);
    return () => clearTimeout(id);
  }, []);

  if (contextLost) {
    return <WebGLFallback />;
  }

  const dpr: [number, number] | number =
    qualityPreset === 'high'
      ? [1, 1.5] // PERF: was [1, 2] -> 4x pixels on retina/4K screens
      : qualityPreset === 'medium'
      ? [1, 1.25]
      : 1;

  return (
    <CanvasErrorBoundary fallback={<WebGLFallback />}>
      <div className={className}>
        <Canvas
          shadows={{ type: PCFSoftShadowMap, enabled: qualityPreset !== 'low' }}
          camera={{
            position: DEFAULT_CAMERA_POSITION,
            fov: 48,
            near: 0.8,
            far: 4200,
          }}
          gl={{
            antialias: qualityPreset !== 'low',
            powerPreference: 'high-performance',
            stencil: false,
            depth: true,
            toneMapping: ACESFilmicToneMapping,
            toneMappingExposure: 1.24,
          }}
          dpr={dpr}
          onCreated={({ gl }) => {
            // PERF: in production don't force a synchronous shader-link status
            // check (getProgramInfoLog) — it blocks until each program links.
            gl.debug.checkShaderErrors = process.env.NODE_ENV !== 'production';
            gl.domElement.addEventListener(
              'webglcontextlost',
              (e) => {
                e.preventDefault();
                setContextLost(true);
              },
              { once: true }
            );
          }}
          style={{ width: '100%', height: '100%' }}
        >
          {/* ── PERF: auto-lower quality when FPS stays low (never raises it back) ── */}
          {monitorReady && (
          <PerformanceMonitor
            bounds={() => [40, 120]}
            flipflops={2}
            onDecline={() => {
              const store = useSimulationStore.getState();
              if (store.qualityPreset === 'high') store.setQualityPreset('medium');
              else if (store.qualityPreset === 'medium') store.setQualityPreset('low');
            }}
          />
          )}

          {/* ── Camera Framing & Controlled OrbitControls ── */}
          <CameraRig
            enableOrbitControls={enableOrbitControls}
            enableZoom={enableZoom}
          />

          {/* ── Phase 4 3D Forest Environment ── */}
          <ForestEnvironment />

          {/* ── Intro lights kept mounted (avoids a full shader recompile at intro end) ── */}
          <PersistentCinematicLights />
          <ShaderWarmup />

          {/* ── Opening 3D Cinematic Story Sequence (Disposes cleanly after finish/skip) ── */}
          <CinematicDirector />

          {/* ── Phase 5 Fire, Smoke, Embers & Cluster Lighting ── */}
          <FireSimulationVisuals />

          {/* ── Phase 6 Interactive Scenario Zones, Tool Cursors & Water Mist ── */}
          <ScenarioVisuals3D />

          {/* ── Future Phase 7+ Scene Slot ── */}
          {children}

          {/* ── Dev Performance Monitor ── */}
          {LazyPerf && (
            <Suspense fallback={null}>
              <LazyPerf position="top-left" />
            </Suspense>
          )}
        </Canvas>
      </div>
    </CanvasErrorBoundary>
  );
}

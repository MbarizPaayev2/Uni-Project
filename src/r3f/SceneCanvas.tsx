'use client';

import React, { Component, Suspense, useEffect, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ACESFilmicToneMapping, PCFSoftShadowMap, PerspectiveCamera } from 'three';
import { useSimulationStore } from '@/store/simulationStore';
import { AdaptiveResolution } from '@/r3f/AdaptiveResolution';
import { ForestEnvironment } from '@/r3f/environment/ForestEnvironment';
import { ScenePointLightRig } from '@/r3f/environment/ScenePointLightRig';
import { FireSimulationVisuals } from '@/r3f/fire/FireSimulationVisuals';
import { CinematicDirector } from '@/r3f/cinematic/CinematicDirector';
import { ScenarioVisuals3D } from '@/r3f/scenarios/ScenarioVisuals3D';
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

// ─── WebGL Fullscreen & Viewport Resize Sync ───────────────────
function CanvasViewportSync() {
  const gl = useThree((s) => s.gl);
  const setSize = useThree((s) => s.setSize);
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    const timers: number[] = [];
    let rafId = 0;

    const syncViewport = () => {
      const host = gl.domElement.parentElement?.parentElement;
      const rect = host?.getBoundingClientRect();
      const docFullscreen = Boolean(
        document.fullscreenElement ||
          (document as unknown as { webkitFullscreenElement?: Element | null })
            .webkitFullscreenElement
      );
      let w = rect?.width && rect.width > 0 ? rect.width : window.innerWidth;
      let h = rect?.height && rect.height > 0 ? rect.height : window.innerHeight;
      if (docFullscreen) {
        w = Math.max(w, window.innerWidth);
        h = Math.max(h, window.innerHeight);
      }
      const nextW = Math.max(1, Math.round(w));
      const nextH = Math.max(1, Math.round(h));
      setSize(nextW, nextH);
      if (camera instanceof PerspectiveCamera) {
        camera.aspect = nextW / nextH;
        camera.updateProjectionMatrix();
      }
    };

    const scheduleSync = () => {
      syncViewport();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(syncViewport);
      timers.push(window.setTimeout(syncViewport, 150));
      timers.push(window.setTimeout(syncViewport, 350));
    };

    window.addEventListener('resize', scheduleSync);
    document.addEventListener('fullscreenchange', scheduleSync);
    document.addEventListener('webkitfullscreenchange', scheduleSync);
    window.visualViewport?.addEventListener('resize', scheduleSync);

    return () => {
      window.removeEventListener('resize', scheduleSync);
      document.removeEventListener('fullscreenchange', scheduleSync);
      document.removeEventListener('webkitfullscreenchange', scheduleSync);
      window.visualViewport?.removeEventListener('resize', scheduleSync);
      if (rafId) cancelAnimationFrame(rafId);
      for (const id of timers) clearTimeout(id);
    };
  }, [gl, setSize, camera]);

  return null;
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

  if (contextLost) {
    return <WebGLFallback />;
  }

  const dpr: [number, number] | number =
    qualityPreset === 'high'
      ? [1, 2]
      : qualityPreset === 'medium'
      ? [1, 1.5]
      : 1;

  return (
    <CanvasErrorBoundary fallback={<WebGLFallback />}>
      <div className={`relative overflow-hidden ${className}`}>
        <Canvas
          resize={{ scroll: false, debounce: { scroll: 50, resize: 0 } }}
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
            toneMappingExposure: 1.14,
          }}
          dpr={dpr}
          onCreated={({ gl }) => {
            if (process.env.NODE_ENV === 'production') {
              gl.debug.checkShaderErrors = false;
            }
            gl.domElement.addEventListener(
              'webglcontextlost',
              (e) => {
                e.preventDefault();
                setContextLost(true);
              },
              { once: true }
            );
          }}
          style={{ width: '100%', height: '100%', display: 'block' }}
        >
          <CanvasViewportSync />
          <AdaptiveResolution maxDpr={Array.isArray(dpr) ? dpr[1] : dpr} />
          {/* ── Camera Framing & Controlled OrbitControls ── */}
          <CameraRig
            enableOrbitControls={enableOrbitControls}
            enableZoom={enableZoom}
          />

          {/* ── Constant PointLight Pool (prevents NUM_POINT_LIGHTS shader invalidation) ── */}
          <ScenePointLightRig />

          {/* ── Phase 4 3D Forest Environment ── */}
          <ForestEnvironment />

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

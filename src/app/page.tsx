'use client';

import React, { Suspense, useState, useEffect, useRef } from 'react';
import type { SectionId } from '@/types';
import { SceneCanvas } from '@/r3f/SceneCanvas';
import { Navigation } from '@/components/layout/Navigation';
import { LandingSection } from '@/components/sections/LandingSection';
import { SectionAIntro } from '@/components/sections/SectionAIntro';
import { SectionCFireTypes } from '@/components/sections/SectionCFireTypes';
import { SectionDSpreadFactors } from '@/components/sections/SectionDSpreadFactors';
import { SectionICoordination } from '@/components/sections/SectionICoordination';
import { SectionJCivilProtection } from '@/components/sections/SectionJCivilProtection';
import { SectionSimulationFrame } from '@/components/sections/SectionSimulationFrame';
import { SectionScenarioFrame } from '@/components/sections/SectionScenarioFrame';
import { SectionQuizFrame } from '@/components/sections/SectionQuizFrame';
import { SectionConclusion } from '@/components/sections/SectionConclusion';
import { useActiveSection } from '@/hooks/useActiveSection';
import { useMobileDetect } from '@/hooks/useMobileDetect';
import { useSimulationWorker } from '@/hooks/useSimulationWorker';
import { useSimulationStore } from '@/store/simulationStore';

const SECTION_IDS: readonly SectionId[] = [
  'landing',
  'section-a',
  'section-c',
  'section-d',
  'section-i',
  'section-j',
  'simulation',
  'scenario',
  'quiz',
  'conclusion',
];

export default function HomePage() {
  const { activeSection, scrollToSection } = useActiveSection(SECTION_IDS);
  const isMobile = useMobileDetect();
  useSimulationWorker();

  const [orbitActive, setOrbitActive] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);
  const appliedMobilePresetRef = useRef(false);

  const ignitionMode = useSimulationStore((s) => s.ignitionMode);

  // Automatically select Low quality preset on mobile viewports (without disabling 3D forest)
  useEffect(() => {
    if (isMobile && !appliedMobilePresetRef.current) {
      appliedMobilePresetRef.current = true;
      useSimulationStore.getState().setQualityPreset('low');
    }
  }, [isMobile]);

  // Release 3D pointer lock & ignition mode cleanly when navigating away from Simulation stage
  useEffect(() => {
    if (activeSection !== 'simulation') {
      if (orbitActive) setOrbitActive(false);
      if (ignitionMode) useSimulationStore.getState().setIgnitionMode(false);
    }
  }, [activeSection, orbitActive, ignitionMode]);

  const handleReplayLanding = () => {
    scrollToSection('landing');
    setReplayNonce((n) => n + 1);
  };

  const canOrbitCanvas = activeSection === 'simulation' && orbitActive;
  const canInteractCanvas = activeSection === 'simulation' && (orbitActive || ignitionMode);

  return (
    <div className="relative min-h-screen bg-forest-950 text-text-primary">
      {/* ── Fixed Top Navigation ── */}
      <Navigation
        currentSection={activeSection}
        onSectionChange={scrollToSection}
        onReplayLanding={handleReplayLanding}
      />

      {/* ── Shared R3F 3D Forest & Fire Stage (Desktop + Adaptive Low-Preset Mobile) ── */}
      <div
        className={[
          'fixed inset-0 z-0',
          canInteractCanvas ? 'pointer-events-auto' : 'pointer-events-none',
          ignitionMode && activeSection === 'simulation' ? 'cursor-crosshair' : '',
        ].join(' ')}
        aria-hidden={!canInteractCanvas}
      >
        <Suspense fallback={<CanvasLoadingFallback />}>
          <SceneCanvas
            enableOrbitControls={canOrbitCanvas}
            enableZoom={canOrbitCanvas}
          />
        </Suspense>
      </div>

      {/* ── Foreground Experience Flow (Canonical 10 MVP Sections) ── */}
      <main className="relative z-10 pointer-events-none">
        <div className="pointer-events-auto">
          <LandingSection
            onNavigate={scrollToSection}
            replayNonce={replayNonce}
          />
          <SectionAIntro />
          <SectionCFireTypes />
          <SectionDSpreadFactors />
          <SectionICoordination />
          <SectionJCivilProtection />
        </div>

        {/* Simulation section lets open viewport center pass pointer events to SceneCanvas */}
        <SectionSimulationFrame
          isMobile={isMobile}
          orbitActive={orbitActive}
          onToggleOrbit={() => setOrbitActive((v) => !v)}
        />

        <div className="pointer-events-auto">
          <SectionScenarioFrame />
          <SectionQuizFrame />
          <SectionConclusion
            onNavigate={scrollToSection}
            onReplayLanding={handleReplayLanding}
          />
        </div>
      </main>
    </div>
  );
}

function CanvasLoadingFallback() {
  return (
    <div className="w-full h-full bg-forest-950 flex items-center justify-center">
      <span className="text-label font-mono text-text-muted">
        3D meşə mühiti hazırlanır...
      </span>
    </div>
  );
}

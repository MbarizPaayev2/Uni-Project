'use client';

import React, { Suspense, useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import type { SectionId } from '@/types';
const SceneCanvas = dynamic(
  () => import('@/r3f/SceneCanvas').then((m) => m.SceneCanvas),
  { ssr: false }
);
import { Navigation } from '@/components/layout/Navigation';
import { LandingSection } from '@/components/sections/LandingSection';
import { SectionAIntro } from '@/components/sections/SectionAIntro';
import { SectionCFireTypes } from '@/components/sections/SectionCFireTypes';
import { SectionDSpreadFactors } from '@/components/sections/SectionDSpreadFactors';
import { SectionICoordination } from '@/components/sections/SectionICoordination';
import { SectionJCivilProtection } from '@/components/sections/SectionJCivilProtection';
import { SectionKRecovery } from '@/components/sections/SectionKRecovery';
import { SectionSimulationFrame } from '@/components/sections/SectionSimulationFrame';
import { SectionScenarioFrame } from '@/components/sections/SectionScenarioFrame';
import { SectionQuizFrame } from '@/components/sections/SectionQuizFrame';
import { SectionConclusion } from '@/components/sections/SectionConclusion';
import { useActiveSection } from '@/hooks/useActiveSection';
import { useGsapScroll } from '@/hooks/useGsapScroll';
import { useMobileDetect } from '@/hooks/useMobileDetect';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSimulationWorker } from '@/hooks/useSimulationWorker';
import { useScenarioRunner } from '@/scenarios/useScenarioRunner';
import { useCinematicStore } from '@/store/cinematicStore';
import { useScenarioStore } from '@/store/scenarioStore';
import { useSimulationStore } from '@/store/simulationStore';
import { CinematicIntroOverlay } from '@/components/cinematic/CinematicIntroOverlay';
import { PresenterBar } from '@/components/layout/PresenterBar';
import { ScenarioMissionOverlay } from '@/components/scenarios/ScenarioMissionOverlay';

const SECTION_IDS: readonly SectionId[] = [
  'landing',
  'section-a',
  'section-c',
  'section-d',
  'section-i',
  'section-j',
  'section-k',
  'simulation',
  'scenario',
  'quiz',
  'conclusion',
];


// PERF: these sections take no props and read their own store state, so they
// never need to re-render with the page. Without memo, every page-level state
// change (intro ending, active section on scroll, scenario phase) re-rendered
// all of them at once, which cost ~55 ms when the opening film finished.
const MemoSectionAIntro = React.memo(SectionAIntro);
const MemoSectionCFireTypes = React.memo(SectionCFireTypes);
const MemoSectionDSpreadFactors = React.memo(SectionDSpreadFactors);
const MemoSectionICoordination = React.memo(SectionICoordination);
const MemoSectionJCivilProtection = React.memo(SectionJCivilProtection);
const MemoSectionKRecovery = React.memo(SectionKRecovery);
const MemoSectionScenarioFrame = React.memo(SectionScenarioFrame);
const MemoSectionQuizFrame = React.memo(SectionQuizFrame);

export default function HomePage() {
  const { activeSection, scrollToSection } = useActiveSection(SECTION_IDS);
  const isMobile = useMobileDetect();
  const reducedMotion = useReducedMotion();

  const [orbitActive, setOrbitActive] = useState(false);
  const [presenterMode, setPresenterMode] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);
  const appliedMobilePresetRef = useRef(false);

  const ignitionMode = useSimulationStore((s) => s.ignitionMode);
  const scenarioPhase = useScenarioStore((s) => s.phase);
  const scenarioTool = useScenarioStore((s) => s.activeTool);
  const cinematicStatus = useCinematicStore((s) => s.status);
  const hasCompletedIntro = useCinematicStore((s) => s.hasCompletedOnce);
  const isIntroPlaying = cinematicStatus === 'PLAYING';
  const isScenarioStage = scenarioPhase !== 'IDLE';
  const isScenarioInteractive =
    scenarioPhase === 'BRIEFING' ||
    scenarioPhase === 'ACTIVE' ||
    scenarioPhase === 'OBJECTIVE_COMPLETED';

  // Respect OS prefers-reduced-motion automatically on initial load
  useEffect(() => {
    if (reducedMotion && !hasCompletedIntro && cinematicStatus === 'PLAYING') {
      useCinematicStore.getState().skipIntro();
    }
  }, [reducedMotion, hasCompletedIntro, cinematicStatus]);

  // Automatically select Low quality preset on mobile viewports (without disabling 3D forest)
  useEffect(() => {
    if (isMobile && !appliedMobilePresetRef.current) {
      appliedMobilePresetRef.current = true;
      useSimulationStore.getState().setQualityPreset('low');
    }
  }, [isMobile]);

  // Release 3D pointer lock & ignition mode cleanly when navigating away from Simulation stage
  const prevActiveSectionRef = useRef<SectionId>(activeSection);
  useEffect(() => {
    const leftSimulation =
      prevActiveSectionRef.current === 'simulation' && activeSection !== 'simulation';
    prevActiveSectionRef.current = activeSection;

    if (leftSimulation || isScenarioStage || isIntroPlaying) {
      if (orbitActive) setOrbitActive(false);
      if (ignitionMode) useSimulationStore.getState().setIgnitionMode(false);
    }
  }, [activeSection, orbitActive, ignitionMode, isScenarioStage, isIntroPlaying]);

  // Keep scroll anchored smoothly onto #scenario when exiting operational mission stage
  const prevScenarioStageRef = useRef(false);
  useEffect(() => {
    if (prevScenarioStageRef.current && !isScenarioStage) {
      requestAnimationFrame(() => {
        const el = document.getElementById('scenario');
        if (el) el.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
      });
    }
    prevScenarioStageRef.current = isScenarioStage;
  }, [isScenarioStage]);

  // Prevent background page scroll during Cinematic Intro or active Scenario Mission HUD
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isScenarioStage || isIntroPlaying) {
      if (isIntroPlaying) {
        // A reload restores the old scroll position; the film (and the landing
        // it hands over to) must always start from the top of the page.
        if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isScenarioStage, isIntroPlaying]);

  const handleNavigateSection = (id: SectionId) => {
    if (isIntroPlaying) {
      useCinematicStore.getState().skipIntro();
    }
    if (isScenarioStage && id !== 'scenario') {
      useScenarioStore.getState().exitScenario();
    }
    scrollToSection(id);
  };

  useGsapScroll(!reducedMotion && !isIntroPlaying);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'p' || e.key === 'P') {
        if (!isIntroPlaying) setPresenterMode((v) => !v);
        return;
      }
      if (!presenterMode) return;
      if (e.key === 'Escape') {
        setPresenterMode(false);
        return;
      }
      const curIdx = SECTION_IDS.indexOf(activeSection);
      if ((e.key === 'ArrowRight' || e.key === 'PageDown') && curIdx >= 0 && curIdx < SECTION_IDS.length - 1) {
        e.preventDefault();
        scrollToSection(SECTION_IDS[curIdx + 1]);
      } else if ((e.key === 'ArrowLeft' || e.key === 'PageUp') && curIdx > 0) {
        e.preventDefault();
        scrollToSection(SECTION_IDS[curIdx - 1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [presenterMode, activeSection, isIntroPlaying, scrollToSection]);

  const handleReplayLanding = () => {
    if (isScenarioStage) {
      useScenarioStore.getState().exitScenario();
    }
    scrollToSection('landing');
    useCinematicStore.getState().replayIntro();
    setReplayNonce((n) => n + 1);
  };

  const canOrbitCanvas =
    !isIntroPlaying &&
    (((orbitActive && !isScenarioStage) || isScenarioInteractive));
  const canInteractCanvas =
    !isIntroPlaying &&
    ((((orbitActive || ignitionMode) && !isScenarioStage) || isScenarioInteractive));
  const showCrosshairCursor =
    !isIntroPlaying &&
    ((ignitionMode && !isScenarioStage) ||
      (isScenarioInteractive && scenarioTool !== 'NONE'));

  return (
    <div className="relative min-h-screen bg-forest-950 text-text-primary">
      <SimulationBridges />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-hud focus:bg-forest-900 focus:text-white focus:border focus:border-fire-500"
      >
        Əsas məzmuna keç
      </a>
      {/* ── Fixed Top Navigation (Fades gently in after opening cinematic) ── */}
      <div
        className={
          isIntroPlaying
            ? 'opacity-0 pointer-events-none transition-opacity duration-500'
            : 'opacity-100 transition-opacity duration-700'
        }
      >
        <Navigation
          currentSection={isScenarioStage ? 'scenario' : activeSection}
          onSectionChange={handleNavigateSection}
          onReplayLanding={handleReplayLanding}
          presenterMode={presenterMode}
          onTogglePresenter={() => setPresenterMode((v) => !v)}
        />
      </div>

      {presenterMode && !isIntroPlaying && !isScenarioStage && (
        <PresenterBar
          currentSection={activeSection}
          onNavigate={handleNavigateSection}
          onReplayIntro={handleReplayLanding}
          onExit={() => setPresenterMode(false)}
        />
      )}

      {/* ── Shared R3F 3D Forest & Fire Stage (Desktop + Adaptive Low-Preset Mobile) ── */}
      <div
        className={[
          'fixed inset-0 w-screen h-[100dvh] z-0 overflow-hidden',
          canInteractCanvas ? 'pointer-events-auto' : 'pointer-events-none',
          showCrosshairCursor ? 'cursor-crosshair' : '',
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

      {/* ── Opening 3D Cinematic Story Overlay (Minimal Skip/Mute + Closing Message) ── */}
      <CinematicIntroOverlay />

      {/* ── Phase 6 Operational Scenario Briefing / Active Mission HUD / Evaluation ── */}
      <ScenarioMissionOverlay />

      {/* ── Foreground Experience Flow (Canonical 11 MVP Sections) ── */}
      <main
        id="main-content"
        style={isScenarioStage ? { display: 'none' } : undefined}
        className="relative z-10 pointer-events-none"
        aria-hidden={isScenarioStage || isIntroPlaying}
      >
        <div
          className={
            isScenarioStage || isIntroPlaying
              ? 'pointer-events-none'
              : 'pointer-events-auto'
          }
        >
          <LandingSection
            onNavigate={handleNavigateSection}
            replayNonce={replayNonce}
          />
          <MemoSectionAIntro />
          <MemoSectionCFireTypes />
          <MemoSectionDSpreadFactors />
          <MemoSectionICoordination />
          <MemoSectionJCivilProtection />
          <MemoSectionKRecovery />
        </div>

        {/* Simulation section lets open viewport center pass pointer events to SceneCanvas */}
        <SectionSimulationFrame
          isMobile={isMobile}
          orbitActive={orbitActive}
          onToggleOrbit={() => setOrbitActive((v) => !v)}
        />

        <div className={isScenarioStage ? 'pointer-events-none' : 'pointer-events-auto'}>
          <MemoSectionScenarioFrame />
          <MemoSectionQuizFrame />
          <SectionConclusion
            onNavigate={handleNavigateSection}
            onReplayLanding={handleReplayLanding}
          />
        </div>
      </main>
    </div>
  );
}

/**
 * PERF: these hooks subscribe to per-tick simulation state. Hosting them in
 * HomePage re-rendered the ENTIRE page (all 10 sections + overlays) on every
 * simulation tick; isolated here, only this null component re-renders.
 */
function SimulationBridges() {
  useSimulationWorker();
  useScenarioRunner();
  return null;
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

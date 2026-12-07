'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import {
  AlertTriangleIcon,
  CheckIcon,
  CompassIcon,
  RotateCcwIcon,
  ShieldIcon,
  WindIcon,
} from '@/components/ui/Icons';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useScenarioStore } from '@/store/scenarioStore';
import { useSimulationStore } from '@/store/simulationStore';
import type { ScenarioDifficulty, ScenarioGrade } from '@/scenarios/types';
import { ScenarioGuideModal } from './ScenarioGuideModal';
import { ScenarioMinimap } from './ScenarioMinimap';

const DIFFICULTY_META: Record<
  ScenarioDifficulty,
  { labelAz: string; variant: 'safe' | 'warning' | 'fire' | 'info' }
> = {
  EASY: { labelAz: 'ASAN', variant: 'safe' },
  MEDIUM: { labelAz: 'ORTA', variant: 'warning' },
  HARD: { labelAz: 'ÇƏTİN', variant: 'fire' },
  EXPERT: { labelAz: 'EKSPERT', variant: 'fire' },
};

const GRADE_META: Record<
  ScenarioGrade,
  { titleAz: string; badgeVariant: 'safe' | 'warning' | 'fire' | 'info'; accent: string }
> = {
  EXCELLENT: {
    titleAz: 'MÜƏSSƏR MÜDAFİƏ · MÜƏKKƏMMƏL',
    badgeVariant: 'safe',
    accent: 'text-emerald-400',
  },
  SUCCESS: {
    titleAz: 'ƏMƏLİYYAT UĞURLA TAMAMLANDI',
    badgeVariant: 'safe',
    accent: 'text-emerald-300',
  },
  PARTIAL: {
    titleAz: 'QİSMƏN UĞURLU NƏTİCƏ',
    badgeVariant: 'warning',
    accent: 'text-amber-300',
  },
  FAILED: {
    titleAz: 'ƏMƏLİYYAT UĞURSUZ OLDU',
    badgeVariant: 'fire',
    accent: 'text-red-400',
  },
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ScenarioMissionOverlay: React.FC = () => {
  const phase = useScenarioStore((s) => s.phase);
  const scenario = useScenarioStore((s) => s.activeScenario);
  const activeTool = useScenarioStore((s) => s.activeTool);
  const firebreakHasAnchor = useScenarioStore((s) => s.firebreakHasAnchor);
  const waterRemaining = useScenarioStore((s) => s.waterRemaining);
  const waterMax = useScenarioStore((s) => s.waterMax);
  const waterCooldown = useScenarioStore((s) => s.waterCooldownRemaining);
  const firebreakRemaining = useScenarioStore((s) => s.firebreakRemaining);
  const firebreakMax = useScenarioStore((s) => s.firebreakMax);
  const firebreakCooldown = useScenarioStore((s) => s.firebreakCooldownRemaining);
  const lastToolFeedbackAz = useScenarioStore((s) => s.lastToolFeedbackAz);
  const elapsedScenarioSeconds = useScenarioStore((s) => s.elapsedScenarioSeconds);
  const stabilizeTimerSeconds = useScenarioStore((s) => s.stabilizeTimerSeconds);
  const zoneTelemetry = useScenarioStore((s) => s.zoneTelemetry);
  const objectives = useScenarioStore((s) => s.objectives);
  const eventLog = useScenarioStore((s) => s.eventLog);
  const latestToast = useScenarioStore((s) => s.latestToast);
  const evaluation = useScenarioStore((s) => s.evaluation);
  const guidedDemoActive = useScenarioStore((s) => s.guidedDemoActive);
  const guidedDemoMessageAz = useScenarioStore((s) => s.guidedDemoMessageAz);
  const helicopterCooldown = useScenarioStore((s) => s.helicopterCooldownRemaining);

  const deployScenario = useScenarioStore((s) => s.deployScenario);
  const startPracticalDemo = useScenarioStore((s) => s.startPracticalDemo);
  const stopPracticalDemo = useScenarioStore((s) => s.stopPracticalDemo);
  const deployHelicopterDrop = useScenarioStore((s) => s.deployHelicopterDrop);
  const setActiveTool = useScenarioStore((s) => s.setActiveTool);
  const cancelFirebreakAnchor = useScenarioStore((s) => s.cancelFirebreakAnchor);
  const pauseScenario = useScenarioStore((s) => s.pauseScenario);
  const resumeScenario = useScenarioStore((s) => s.resumeScenario);
  const replayScenario = useScenarioStore((s) => s.replayScenario);
  const exitScenario = useScenarioStore((s) => s.exitScenario);
  const resetCameraToScenario = useScenarioStore((s) => s.resetCameraToScenario);
  const dismissToast = useScenarioStore((s) => s.dismissToast);
  const autoCarveContainmentCorridor = useScenarioStore((s) => s.autoCarveContainmentCorridor);
  const autoWaterFrontline = useScenarioStore((s) => s.autoWaterFrontline);

  const metrics = useSimulationStore((s) => s.metrics);
  const params = useSimulationStore((s) => s.params);
  const tickRate = useSimulationStore((s) => s.tickRate);
  const setTickRate = useSimulationStore((s) => s.setTickRate);

  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'objectives' | 'map'>('none');
  const [topDownView, setTopDownView] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const openScenarioGuide = React.useCallback(() => {
    if (phase === 'ACTIVE' || phase === 'OBJECTIVE_COMPLETED') {
      pauseScenario();
    }
    setGuideOpen(true);
  }, [phase, pauseScenario]);

  const toggleTopDownView = React.useCallback(() => {
    if (!scenario) return;
    if (topDownView) {
      resetCameraToScenario();
      setTopDownView(false);
    } else {
      const tx = scenario.cameraView.target[0];
      const ty = scenario.cameraView.target[1];
      const tz = scenario.cameraView.target[2];
      useSimulationStore.getState().requestCameraFocus(
        [tx, ty + 175, tz + 48],
        [tx, ty, tz]
      );
      setTopDownView(true);
    }
  }, [scenario, topDownView, resetCameraToScenario]);

  React.useEffect(() => {
    if (phase !== 'ACTIVE' && phase !== 'OBJECTIVE_COMPLETED' && phase !== 'PAUSED') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '1') setActiveTool('NONE');
      else if (e.key === '2') setActiveTool('WATER');
      else if (e.key === '3') setActiveTool('FIREBREAK');
      else if (e.key === 't' || e.key === 'T') toggleTopDownView();
      else if (e.key === ' ') {
        e.preventDefault();
        if (phase === 'PAUSED') resumeScenario();
        else pauseScenario();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, setActiveTool, toggleTopDownView, pauseScenario, resumeScenario]);

  // Keyboard shortcuts during mission (Escape cancels firebreak anchor or toggles Pause)
  useEffect(() => {
    if (phase === 'IDLE') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fireRuntimeState.firebreakAnchor) {
          cancelFirebreakAnchor();
        } else if (phase === 'ACTIVE' || phase === 'OBJECTIVE_COMPLETED') {
          pauseScenario();
        } else if (phase === 'PAUSED') {
          resumeScenario();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, cancelFirebreakAnchor, pauseScenario, resumeScenario]);

  // Auto-dismiss transient event notifications cleanly after 6s
  useEffect(() => {
    if (!latestToast) return;
    const timer = setTimeout(() => {
      dismissToast();
    }, 6000);
    return () => clearTimeout(timer);
  }, [latestToast, dismissToast]);

  if (phase === 'IDLE' || !scenario) return null;

  const diffMeta = DIFFICULTY_META[scenario.difficulty];
  const remainingSec = Math.max(0, scenario.timeLimitSeconds - elapsedScenarioSeconds);
  const completedCount = objectives.filter((o) => o.status === 'COMPLETED').length;

  // Protected asset summary readout
  const assetZones = Object.values(zoneTelemetry).filter(
    (z) => z.type === 'PROTECTED' || z.type === 'CRITICAL'
  );
  const minAssetIntegrity =
    assetZones.length > 0
      ? Math.min(...assetZones.map((z) => z.integrityPct))
      : 100;

  // ── BRIEFING PHASE ──────────────────────────────────────────
  if (phase === 'BRIEFING') {
    return (
      <div
        className="fixed inset-0 top-14 z-30 pointer-events-none flex items-center justify-start p-4 sm:p-6 lg:p-8"
        data-testid="scenario-briefing-overlay"
      >
        <div className="pointer-events-auto w-full max-w-xl max-h-[calc(100vh-5.5rem)] overflow-y-auto rounded-card bg-[rgba(10,26,13,0.92)] backdrop-blur-hud border border-forest-600/60 shadow-hud-panel p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-forest-700/50 pb-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono uppercase tracking-widest text-fire-400">
                {scenario.code} · {scenario.sectorLabel}
              </span>
              <Badge variant={diffMeta.variant}>{diffMeta.labelAz}</Badge>
            </div>
            <span className="text-xs font-mono text-text-muted">
              Limit: {formatClock(scenario.timeLimitSeconds)}
            </span>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-bold text-text-primary">
              {scenario.titleAz}
            </h2>
            <p className="text-xs font-mono text-forest-300">{scenario.locationAz}</p>
            <p className="text-sm text-text-secondary leading-relaxed pt-1">
              {scenario.briefingAz}
            </p>
          </div>

          {/* Environment conditions */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
            <div className="rounded-hud bg-forest-950/75 border border-forest-700/50 p-2.5">
              <span className="text-text-muted block text-[10px]">KÜLƏK</span>
              <span className="text-text-primary font-semibold">
                {scenario.initialParams.windSpeed} km/s · {scenario.initialParams.windDirection}°
              </span>
            </div>
            <div className="rounded-hud bg-forest-950/75 border border-forest-700/50 p-2.5">
              <span className="text-text-muted block text-[10px]">TEMP / RÜTUBƏT</span>
              <span className="text-text-primary font-semibold">
                {scenario.initialParams.temperature}°C / {scenario.initialParams.humidity}%
              </span>
            </div>
            <div className="rounded-hud bg-forest-950/75 border border-forest-700/50 p-2.5">
              <span className="text-text-muted block text-[10px]">SU REZERVİ</span>
              <span className="text-sky-300 font-semibold">
                {scenario.resources.waterInitial} Vahid
              </span>
            </div>
            <div className="rounded-hud bg-forest-950/75 border border-forest-700/50 p-2.5">
              <span className="text-text-muted block text-[10px]">ZOLAQ RESURSU</span>
              <span className="text-amber-300 font-semibold">
                {scenario.resources.firebreakInitial} Vahid
              </span>
            </div>
          </div>

          {/* 3-Step Interactive Guide inside Briefing */}
          <div className="rounded-hud border border-amber-500/40 bg-amber-950/20 p-3 space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-amber-300 block">
              Necə Oynanılır? (3 Addımlı Bələdçi)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
              <div className="rounded bg-forest-950/75 border border-forest-700/50 p-2">
                <span className="font-mono font-bold text-amber-300 block">1. Zolaq Aç [3]</span>
                <span className="text-text-secondary">
                  Mavi dəhlizdə 2 nöqtə seçin (və ya <b>Dəhlizi Qaz</b> basın).
                </span>
              </div>
              <div className="rounded bg-forest-950/75 border border-forest-700/50 p-2">
                <span className="font-mono font-bold text-sky-300 block">2. Su At [2]</span>
                <span className="text-text-secondary">
                  Xəritədə/3D-də alovun üstünə klikləyin (və ya <b>Cəbhəyə Su At</b>).
                </span>
              </div>
              <div className="rounded bg-forest-950/75 border border-forest-700/50 p-2">
                <span className="font-mono font-bold text-emerald-300 block">3. Sabitləşdir</span>
                <span className="text-text-secondary">
                  Məqsədlər HAZIR olduqda sabitləşmə sayğacı qalibiyyəti təsdiqləyir.
                </span>
              </div>
            </div>
          </div>

          {/* Objectives preview */}
          <div className="space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-fire-400 block">
              Əməliyyat Məqsədləri
            </span>
            <div className="space-y-1.5">
              {scenario.objectives.map((obj) => (
                <div
                  key={obj.id}
                  className="flex items-start gap-2.5 text-xs bg-forest-950/55 border border-forest-800/70 rounded px-3 py-2"
                >
                  <Badge
                    variant={obj.priority === 'PRIMARY' ? 'fire' : 'muted'}
                    className="shrink-0 mt-0.5 text-[9px]"
                  >
                    {obj.priority === 'PRIMARY'
                      ? 'ƏSAS'
                      : obj.priority === 'SECONDARY'
                      ? 'ƏLAVƏ'
                      : 'BONUS'}
                  </Badge>
                  <div>
                    <p className="text-text-primary font-medium">{obj.titleAz}</p>
                    <p className="text-text-muted text-[11px]">{obj.descriptionAz}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-forest-700/50">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="md"
                onClick={exitScenario}
                data-testid="scenario-back-btn"
              >
                Ssenarilərə Qayıt
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setGuideOpen(true)}
                leftIcon={<CompassIcon className="w-3.5 h-3.5 text-amber-300" />}
                data-testid="briefing-guide-btn"
              >
                Taktiki Bələdçi
              </Button>
            </div>
            <Button
              variant="primary"
              size="md"
              onClick={deployScenario}
              data-testid="scenario-deploy-btn"
            >
              Əməliyyata Başla
            </Button>
          </div>
        </div>

        <ScenarioGuideModal
          open={guideOpen}
          initialTab={scenario.id}
          onClose={() => setGuideOpen(false)}
          hideStartButton
        />
      </div>
    );
  }

  // ── ACTIVE / PAUSED / OBJECTIVE_COMPLETED / COMPLETED / FAILED HUD ──
  const waterPct = Math.round((waterRemaining / Math.max(1, waterMax)) * 100);
  const fbPct = Math.round((firebreakRemaining / Math.max(1, firebreakMax)) * 100);
  const gradeInfo = evaluation ? GRADE_META[evaluation.grade] : null;

  return (
    <div
      className="fixed inset-0 top-14 z-30 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4"
      data-testid="scenario-active-hud"
    >
      {/* ── TOP INCIDENT COMMAND BAR ── */}
      <div className="pointer-events-auto w-full rounded-hud bg-[rgba(10,26,13,0.9)] backdrop-blur-hud border border-forest-600/55 shadow-hud-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Badge variant={diffMeta.variant}>{scenario.code}</Badge>
          <span className="text-xs sm:text-sm font-semibold text-text-primary truncate max-w-[160px] sm:max-w-xs">
            {scenario.titleAz}
          </span>
          {phase === 'OBJECTIVE_COMPLETED' && (
            <Badge variant="safe" className="hidden sm:inline-flex">
              Müdafiə Hazır · Sabitləşdirilir
            </Badge>
          )}
        </div>

        {/* Live authoritative telemetry counters */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-[11px] font-mono tabular-nums">
          <div>
            <span className="text-text-muted mr-1">QALAN:</span>
            <span
              className={`font-semibold ${
                remainingSec < 30 ? 'text-red-400' : 'text-text-primary'
              }`}
            >
              {formatClock(remainingSec)}
            </span>
          </div>
          <div>
            <span className="text-text-muted mr-1">SAHƏ:</span>
            <span className="text-fire-400 font-semibold">
              {metrics.areaBurnedHectares.toFixed(2)} ha
            </span>
          </div>
          <div>
            <span className="text-text-muted mr-1">OCAQ:</span>
            <span className="text-text-primary font-semibold">
              {metrics.activeBurningCount}
            </span>
          </div>
          <div className="hidden sm:block">
            <span className="text-text-muted mr-1">MÜHAFİZƏ:</span>
            <span
              className={`font-semibold ${
                minAssetIntegrity < 90 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {minAssetIntegrity}%
            </span>
          </div>
          <div className="hidden md:flex items-center gap-1 text-text-secondary">
            <WindIcon className="w-3.5 h-3.5 text-forest-300" />
            <span>{params.windSpeed} km/s</span>
          </div>
        </div>

        {/* Action controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              guidedDemoActive ? stopPracticalDemo() : startPracticalDemo()
            }
            className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors ${
              guidedDemoActive
                ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 font-semibold animate-pulse'
                : 'border-sky-400/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
            }`}
            title="Ssenarini 3D simulyasiyada addım-addım praktiki göstər"
            data-testid="hud-live-demo-btn"
          >
            {guidedDemoActive ? '⏹ Demo Dayandır' : '▶ Canlı Demo'}
          </button>
          <button
            type="button"
            onClick={openScenarioGuide}
            className="px-2 py-1 rounded text-[11px] font-mono border border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
            title="Bu ssenarinin addım-addım bələdçisini aç"
            data-testid="hud-guide-btn"
          >
            Bələdçi
          </button>
          <button
            type="button"
            onClick={() =>
              setTickRate(tickRate >= 900 ? 500 : tickRate >= 400 ? 250 : 1100)
            }
            className="px-2 py-1 rounded text-[11px] font-mono border border-forest-600/60 bg-forest-950/75 text-text-secondary hover:text-text-primary"
            title="Simulyasiya sürətini dəyiş (0.5× / 1× / 2×)"
            data-testid="scenario-speed-btn"
          >
            {tickRate >= 900 ? '0.5×' : tickRate >= 400 ? '1×' : '2×'}
          </button>
          <button
            type="button"
            onClick={toggleTopDownView}
            data-testid="scenario-topdown-btn"
            className={[
              'px-2 py-1 rounded text-[11px] font-mono border transition-colors',
              topDownView
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-forest-600/60 bg-forest-950/75 text-text-secondary hover:text-text-primary',
            ].join(' ')}
            title="Yuxarıdan aydın taktiki baxış (T)"
          >
            Quşbaxışı
          </button>
          <button
            type="button"
            onClick={() => {
              setTopDownView(false);
              resetCameraToScenario();
            }}
            className="p-1.5 rounded border border-forest-600/60 bg-forest-950/75 text-text-secondary hover:text-text-primary"
            title="Kameranızı missiya baxışına qaytar"
            aria-label="Kameranızı sıfırla"
          >
            <CompassIcon className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={phase === 'PAUSED' ? resumeScenario : pauseScenario}
            className="px-2.5 py-1 rounded text-[11px] font-semibold border border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
            data-testid="scenario-pause-btn"
          >
            {phase === 'PAUSED' ? 'Davam Et' : 'Fasilə'}
          </button>
          <button
            type="button"
            onClick={exitScenario}
            className="px-2 py-1 rounded text-[11px] font-mono border border-forest-700 text-text-muted hover:text-text-primary"
            data-testid="scenario-exit-btn"
          >
            Çıxış
          </button>
        </div>
      </div>

      {/* ── TRANSIENT DYNAMIC EVENT TOAST ── */}
      {latestToast && (phase === 'ACTIVE' || phase === 'OBJECTIVE_COMPLETED') && (
        <div className="pointer-events-auto self-center max-w-md w-full px-3.5 py-2 rounded-hud bg-[rgba(15,24,18,0.92)] border border-amber-500/60 shadow-hud-panel flex items-start justify-between gap-3">
          <div className="flex items-start gap-2 text-xs">
            <AlertTriangleIcon className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-200">{latestToast.titleAz}</p>
              <p className="text-text-secondary text-[11px]">{latestToast.messageAz}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissToast}
            className="text-text-muted hover:text-text-primary text-xs font-mono"
            aria-label="Bildirişi bağla"
          >
            ×
          </button>
        </div>
      )}

      {/* ── MIDDLE ROW: OBJECTIVES (LEFT) + TACTICAL MINIMAP & LOGS (RIGHT) ── */}
      <div className="flex-1 flex items-start justify-between gap-3 py-2 min-h-0 overflow-hidden">
        {/* Desktop Objectives Panel */}
        <aside className="hidden lg:flex pointer-events-auto flex-col w-72 max-h-full rounded-hud bg-[rgba(10,26,13,0.88)] backdrop-blur-hud border border-forest-600/50 shadow-hud-panel overflow-hidden">
          <div className="px-3 py-2 border-b border-forest-700/50 flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
              Məqsədlər ({completedCount}/{objectives.length})
            </span>
            <ShieldIcon className="w-3.5 h-3.5 text-forest-300" />
          </div>
          <div className="p-2.5 space-y-2 overflow-y-auto">
            {objectives.map((obj) => (
              <div
                key={obj.id}
                className={[
                  'rounded border p-2 text-xs space-y-1',
                  obj.status === 'COMPLETED'
                    ? 'border-emerald-500/50 bg-emerald-950/30'
                    : obj.status === 'FAILED'
                    ? 'border-red-500/60 bg-red-950/35'
                    : obj.status === 'LOCKED'
                    ? 'border-forest-800/70 bg-forest-950/50 opacity-65'
                    : 'border-forest-600/60 bg-forest-950/75',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="font-semibold text-text-primary leading-snug">
                    {obj.titleAz}
                  </span>
                  <span
                    className={[
                      'text-[9px] font-mono uppercase px-1.5 py-0.5 rounded shrink-0',
                      obj.status === 'COMPLETED'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : obj.status === 'FAILED'
                        ? 'bg-red-500/25 text-red-300'
                        : obj.status === 'LOCKED'
                        ? 'bg-forest-800 text-text-muted'
                        : 'bg-fire-600/20 text-fire-300',
                    ].join(' ')}
                  >
                    {obj.status === 'COMPLETED'
                      ? 'HAZIR'
                      : obj.status === 'FAILED'
                      ? 'XƏTA'
                      : obj.status === 'LOCKED'
                      ? 'GÖZLƏYİR'
                      : `${obj.progressPct}%`}
                  </span>
                </div>
                <p className="text-[10px] text-text-muted leading-tight">
                  {obj.detailAz}
                </p>
              </div>
            ))}

            {stabilizeTimerSeconds > 0 && (
              <div className="rounded border border-emerald-500/50 bg-emerald-950/40 px-2.5 py-1.5 text-[11px] font-mono text-emerald-300">
                Sabitləşmə saxlanılır:{' '}
                {Math.min(
                  scenario.stabilizeHoldSeconds,
                  Math.ceil(stabilizeTimerSeconds)
                )}
                /{scenario.stabilizeHoldSeconds}s
              </div>
            )}
          </div>
        </aside>

        {/* Mobile / Tablet Compact Drawer Toggles */}
        <div className="lg:hidden pointer-events-auto flex flex-col gap-1.5 items-start">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setMobileDrawer((d) => (d === 'objectives' ? 'none' : 'objectives'))
              }
              className="px-2.5 py-1.5 rounded-hud text-[11px] font-mono bg-[rgba(10,26,13,0.9)] border border-forest-600/60 text-text-primary shadow"
            >
              Məqsəd ({completedCount}/{objectives.length})
            </button>
            <button
              type="button"
              onClick={() => setMobileDrawer((d) => (d === 'map' ? 'none' : 'map'))}
              className="px-2.5 py-1.5 rounded-hud text-[11px] font-mono bg-[rgba(10,26,13,0.9)] border border-forest-600/60 text-text-primary shadow"
            >
              Xəritə & Jurnal
            </button>
          </div>

          {mobileDrawer === 'objectives' && (
            <div className="w-72 max-w-[calc(100vw-1.5rem)] max-h-56 overflow-y-auto rounded-hud bg-[rgba(10,26,13,0.94)] border border-forest-600/60 p-2.5 space-y-1.5 shadow-hud-panel">
              {objectives.map((obj) => (
                <div
                  key={obj.id}
                  className="rounded border border-forest-700/60 bg-forest-950/75 p-2 text-[11px]"
                >
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-text-primary">{obj.titleAz}</span>
                    <span className="font-mono text-[10px] text-fire-300">
                      {obj.status === 'COMPLETED' ? 'HAZIR' : `${obj.progressPct}%`}
                    </span>
                  </div>
                  <p className="text-[10px] text-text-muted">{obj.detailAz}</p>
                </div>
              ))}
            </div>
          )}

          {mobileDrawer === 'map' && (
            <div className="w-60 max-w-[calc(100vw-1.5rem)] max-h-64 overflow-y-auto rounded-hud bg-[rgba(10,26,13,0.94)] border border-forest-600/60 p-2.5 space-y-2 shadow-hud-panel">
              <ScenarioMinimap scenario={scenario} sizePx={156} />
              <div className="border-t border-forest-700/50 pt-1.5 space-y-1">
                {eventLog.slice(0, 6).map((log) => (
                  <p key={log.id} className="text-[10px] text-text-secondary leading-tight">
                    <span className="font-mono text-text-muted mr-1">
                      [{formatClock(log.simTimeSeconds)}]
                    </span>
                    {log.titleAz}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Desktop Right Panel: Live Tactical Minimap + Event Log */}
        <aside className="hidden lg:flex pointer-events-auto flex-col w-60 max-h-full rounded-hud bg-[rgba(10,26,13,0.88)] backdrop-blur-hud border border-forest-600/50 shadow-hud-panel p-2.5 space-y-2.5 overflow-hidden">
          <ScenarioMinimap scenario={scenario} sizePx={176} />

          <div className="border-t border-forest-700/50 pt-2 flex flex-col min-h-0 flex-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-text-muted mb-1.5">
              Əməliyyat Jurnalı
            </span>
            <div className="overflow-y-auto space-y-1.5 pr-1 max-h-36">
              {eventLog.map((entry) => (
                <div
                  key={entry.id}
                  className="text-[10px] border-l-2 pl-2 py-0.5 border-forest-600"
                  style={{
                    borderColor:
                      entry.severity === 'CRITICAL'
                        ? '#ef4444'
                        : entry.severity === 'WARNING'
                        ? '#f59e0b'
                        : entry.severity === 'SUCCESS'
                        ? '#22c55e'
                        : '#38bdf8',
                  }}
                >
                  <div className="flex justify-between text-text-muted font-mono">
                    <span className="font-semibold text-text-primary">
                      {entry.titleAz}
                    </span>
                    <span>{formatClock(entry.simTimeSeconds)}</span>
                  </div>
                  <p className="text-text-secondary leading-tight">{entry.messageAz}</p>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* ── BOTTOM CENTER RESPONSE TOOLS & RESOURCE DOCK ── */}
      {(phase === 'ACTIVE' || phase === 'OBJECTIVE_COMPLETED') && (
        <div className="pointer-events-none flex flex-col items-center gap-1.5">
          {/* Live Contextual Step-by-Step Guide Banner */}
          <div
            data-testid="scenario-guide-banner"
            className={`pointer-events-auto px-3.5 py-1.5 rounded-full border text-[11px] font-medium shadow-md text-center max-w-[95vw] flex items-center gap-2 ${
              guidedDemoActive
                ? 'bg-emerald-950/90 border-emerald-400/70 text-emerald-100'
                : 'bg-amber-950/85 border-amber-400/50 text-amber-100'
            }`}
          >
            {guidedDemoActive ? (
              <>
                <span>
                  {guidedDemoMessageAz ??
                    'Canlı Praktiki Demo icra olunur...'}
                </span>
                <button
                  type="button"
                  onClick={stopPracticalDemo}
                  className="px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-300/60 text-[10px] font-mono hover:bg-emerald-500/40 shrink-0"
                >
                  İdarəni Ələ Al
                </button>
              </>
            ) : (
              (() => {
                const fbObj = objectives.find(
                  (o) =>
                    o.id.toLowerCase().includes('firebreak') ||
                    o.titleAz.toLowerCase().includes('zola')
                );
                if (fbObj && fbObj.status !== 'COMPLETED') {
                  return 'Bələdçi (1/3): Mavi dəhlizin 2 ucuna klikləyib zolaq çəkin — və ya "Dəhlizi Qaz (Demo)" düyməsini basın.';
                }
                if (metrics.activeBurningCount > 0) {
                  return 'Bələdçi (2/3): İndi Su Müdaxiləsi [2] ilə alova klikləyin — və ya "Cəbhəyə Su At (Demo)" basın.';
                }
                return 'Bələdçi (3/3): Əla! Yanğın sabitləşdirilir — qalibiyyət sayğacının bitməsini gözləyin.';
              })()
            )}
          </div>

          {lastToolFeedbackAz && (
            <div className="pointer-events-auto px-3 py-1 rounded-full bg-[rgba(10,26,13,0.88)] border border-forest-600/50 text-[11px] font-mono text-text-secondary text-center max-w-full truncate">
              {firebreakHasAnchor
                ? '2-ci nöqtəni seçərək xətti tamamlayın (və ya Eyni yer = Qısa zolaq · Ləğv: Esc)'
                : lastToolFeedbackAz}
            </div>
          )}

          <div
            className="pointer-events-auto rounded-hud bg-[rgba(10,26,13,0.92)] backdrop-blur-hud border border-forest-600/60 shadow-hud-panel p-1.5 sm:p-2 flex flex-wrap items-center justify-center gap-2 max-w-full"
            role="toolbar"
            aria-label="Fövqəladə müdaxilə alətləri"
          >
            {/* Camera / Inspect mode */}
            <button
              type="button"
              onClick={() => setActiveTool('NONE')}
              data-testid="tool-camera-btn"
              className={[
                'px-3 py-2 rounded text-xs font-semibold transition-all border',
                activeTool === 'NONE'
                  ? 'bg-forest-600 text-white border-forest-400'
                  : 'bg-forest-950/75 text-text-secondary border-forest-700/60 hover:text-text-primary',
              ].join(' ')}
            >
              Baxış <span className="opacity-60 font-mono text-[10px]">[1]</span>
            </button>

            {/* Water Suppression tool + tank gauge */}
            <button
              type="button"
              onClick={() => setActiveTool('WATER')}
              data-testid="tool-water-btn"
              className={[
                'px-3 py-1.5 rounded text-xs transition-all border min-w-[128px] text-left',
                activeTool === 'WATER'
                  ? 'bg-sky-600/25 text-sky-100 border-sky-400 shadow'
                  : 'bg-forest-950/75 text-text-secondary border-forest-700/60 hover:text-text-primary',
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span>Su Müdaxiləsi <span className="opacity-60 font-mono text-[10px]">[2]</span></span>
                <span className="font-mono text-[10px] text-sky-300">
                  {waterCooldown > 0.1
                    ? `${waterCooldown.toFixed(1)}s`
                    : `${Math.floor(waterRemaining)}/${waterMax}`}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full bg-forest-900 rounded-full overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-200"
                  style={{ width: `${waterPct}%` }}
                />
              </div>
            </button>

            {/* Firebreak Excavation tool + reserve gauge */}
            <button
              type="button"
              onClick={() => setActiveTool('FIREBREAK')}
              data-testid="tool-firebreak-btn"
              className={[
                'px-3 py-1.5 rounded text-xs transition-all border min-w-[138px] text-left',
                activeTool === 'FIREBREAK'
                  ? 'bg-amber-600/25 text-amber-100 border-amber-400 shadow'
                  : 'bg-forest-950/75 text-text-secondary border-forest-700/60 hover:text-text-primary',
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span>Yanğın Zolağı <span className="opacity-60 font-mono text-[10px]">[3]</span></span>
                <span className="font-mono text-[10px] text-amber-300">
                  {firebreakCooldown > 0.1
                    ? `${firebreakCooldown.toFixed(1)}s`
                    : `${Math.floor(firebreakRemaining)}/${firebreakMax}`}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full bg-forest-900 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all duration-200"
                  style={{ width: `${fbPct}%` }}
                />
              </div>
            </button>

            {firebreakHasAnchor && (
              <button
                type="button"
                onClick={cancelFirebreakAnchor}
                className="px-2.5 py-2 rounded text-[11px] font-mono border border-red-500/50 text-red-300 hover:bg-red-500/15"
              >
                Xətti Ləğv Et
              </button>
            )}

            {/* 1-Click Guided Demo / Assist Buttons */}
            <div className="flex items-center gap-1.5 border-l border-forest-700/60 pl-2">
              <button
                type="button"
                onClick={deployHelicopterDrop}
                disabled={helicopterCooldown > 0.05}
                data-testid="heli-support-btn"
                title="3D Rescue 112 Helikopteri ilə aktiv cəbhələrə havadan su bombası at"
                className={`px-2.5 py-2 rounded text-[11px] font-mono border transition-colors ${
                  helicopterCooldown > 0.05
                    ? 'border-forest-700/60 bg-forest-950/60 text-text-muted cursor-not-allowed'
                    : 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30 font-semibold'
                }`}
              >
                {helicopterCooldown > 0.05
                  ? `🚁 ${helicopterCooldown.toFixed(0)}s`
                  : '🚁 Helikopter'}
              </button>
              <button
                type="button"
                onClick={() => autoCarveContainmentCorridor()}
                disabled={firebreakCooldown > 0.1 || firebreakRemaining < 5}
                data-testid="demo-carve-btn"
                className="px-2.5 py-2 rounded text-[11px] font-mono font-semibold bg-amber-500/20 border border-amber-400/60 text-amber-200 hover:bg-amber-500/30 disabled:opacity-40 transition-colors"
                title="Avtomatik olaraq müdafiə dəhlizini qaz (Demo / Kömək)"
              >
                Dəhlizi Qaz (Demo)
              </button>
              <button
                type="button"
                onClick={() => autoWaterFrontline()}
                disabled={waterCooldown > 0.1 || waterRemaining < 10}
                data-testid="demo-water-btn"
                className="px-2.5 py-2 rounded text-[11px] font-mono font-semibold bg-sky-500/20 border border-sky-400/60 text-sky-200 hover:bg-sky-500/30 disabled:opacity-40 transition-colors"
                title="Ən aktiv alov cəbhəsinə su at (Demo / Kömək)"
              >
                Cəbhəyə Su At (Demo)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── PAUSE MODAL ── */}
      {phase === 'PAUSED' && (
        <div
          className="fixed inset-0 z-40 pointer-events-auto bg-forest-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          data-testid="scenario-pause-modal"
        >
          <div className="w-full max-w-sm rounded-card bg-[rgba(10,26,13,0.95)] border border-forest-600/60 shadow-hud-panel p-6 space-y-5 text-center">
            <div className="space-y-1">
              <Badge variant="warning">FASILƏ REJİMİ</Badge>
              <h3 className="text-xl font-bold text-text-primary pt-1">
                {scenario.titleAz}
              </h3>
              <p className="text-xs text-text-secondary">
                Simulyasiya, külək hadisələri və zamanlayıcı müvəqqəti dayandırılıb.
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <Button variant="primary" size="md" onClick={resumeScenario}>
                Əməliyyata Davam Et
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={replayScenario}
                leftIcon={<RotateCcwIcon className="w-4 h-4" />}
              >
                Yenidən Başlat
              </Button>
              <Button variant="ghost" size="md" onClick={exitScenario}>
                Ssenari Seçiminə Qayıt
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── EVALUATION / OUTCOME DEBRIEF MODAL ── */}
      {(phase === 'COMPLETED' || phase === 'FAILED') && evaluation && gradeInfo && (
        <div
          className="fixed inset-0 z-40 pointer-events-auto bg-forest-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          data-testid="scenario-results-modal"
        >
          <div className="w-full max-w-2xl max-h-[calc(100vh-3rem)] overflow-y-auto rounded-card bg-[rgba(10,26,13,0.96)] border border-forest-600/65 shadow-hud-panel p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-forest-700/50 pb-4">
              <div className="space-y-1">
                <Badge variant={gradeInfo.badgeVariant}>{gradeInfo.titleAz}</Badge>
                <h3 className="text-xl sm:text-2xl font-bold text-text-primary pt-1">
                  {scenario.titleAz}
                </h3>
                <p className="text-sm text-text-secondary">{evaluation.summaryAz}</p>
              </div>
              <div className="text-right font-mono shrink-0">
                <span className="text-[11px] text-text-muted block uppercase">
                  YEKUN BAL
                </span>
                <span className={`text-3xl font-bold ${gradeInfo.accent}`}>
                  {evaluation.totalScore}
                </span>
                <span className="text-sm text-text-muted"> / 100</span>
              </div>
            </div>

            {evaluation.failureReasonAz && (
              <div className="rounded-hud border border-red-500/60 bg-red-950/40 px-4 py-3 text-xs text-red-200 flex items-start gap-2.5">
                <AlertTriangleIcon className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold block text-red-300">
                    Uğursuzluq Səbəbi
                  </span>
                  <span>{evaluation.failureReasonAz}</span>
                </div>
              </div>
            )}

            {/* Breakdown grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
              <div className="rounded bg-forest-950/80 border border-forest-700/50 p-2.5">
                <span className="text-[10px] text-text-muted block">MÜHAFİZƏ</span>
                <span className="text-emerald-300 font-bold">
                  {evaluation.breakdown.protectionScore} / 35
                </span>
              </div>
              <div className="rounded bg-forest-950/80 border border-forest-700/50 p-2.5">
                <span className="text-[10px] text-text-muted block">NƏZARƏT</span>
                <span className="text-sky-300 font-bold">
                  {evaluation.breakdown.containmentScore} / 35
                </span>
              </div>
              <div className="rounded bg-forest-950/80 border border-forest-700/50 p-2.5">
                <span className="text-[10px] text-text-muted block">SƏMƏRƏLİLİK</span>
                <span className="text-amber-300 font-bold">
                  {evaluation.breakdown.efficiencyScore} / 15
                </span>
              </div>
              <div className="rounded bg-forest-950/80 border border-forest-700/50 p-2.5">
                <span className="text-[10px] text-text-muted block">SÜRƏT BONUSU</span>
                <span className="text-fire-300 font-bold">
                  {evaluation.breakdown.speedBonus} / 15
                </span>
              </div>
            </div>

            {/* Key metrics summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono border-y border-forest-700/50 py-3">
              <div>
                <span className="text-text-muted block">Yanmış Sahə</span>
                <span className="text-text-primary font-semibold">
                  {evaluation.burnedHectares.toFixed(2)} ha
                </span>
              </div>
              <div>
                <span className="text-text-muted block">Qorunan Bütövlük</span>
                <span className="text-text-primary font-semibold">
                  {evaluation.protectedIntegrityPct}%
                </span>
              </div>
              <div>
                <span className="text-text-muted block">Zolaq Tamamlanması</span>
                <span className="text-text-primary font-semibold">
                  {evaluation.containmentCoveragePct}%
                </span>
              </div>
              <div>
                <span className="text-text-muted block">Vaxt / Resurs</span>
                <span className="text-text-primary font-semibold">
                  {formatClock(evaluation.elapsedSimSeconds)} · {evaluation.firebreakCellsBuilt * 20}m
                </span>
              </div>
            </div>

            {/* Cause-and-Effect Tactical Decision Analysis */}
            <div
              className="rounded-hud border border-forest-700/60 bg-forest-950/70 p-3.5 space-y-2"
              data-testid="scenario-tactical-debrief"
            >
              <span className="text-[11px] font-mono uppercase text-amber-300 block">
                Qərarların və Nəticələrin Təhlili
              </span>
              <ul className="space-y-1.5 text-xs text-text-secondary list-disc list-inside leading-relaxed">
                <li>
                  {evaluation.containmentCoveragePct >= 65
                    ? `Müdafiə zolağı vaxtında (${evaluation.containmentCoveragePct}%) açıldığı üçün əsas yanğın cəbhəsinin irəliləməsi məhdudlaşdırıldı.`
                    : `Müdafiə zolağı tam qapanmadığı üçün (${evaluation.containmentCoveragePct}%) alov boşluqlardan yayılmağa davam etdi.`}
                </li>
                <li>
                  {evaluation.protectedIntegrityPct >= 95
                    ? `Qorunan obyektlər tam (${evaluation.protectedIntegrityPct}%) mühafizə olundu.`
                    : `Yanğın mühafizə perimetrinə yaxınlaşdığı üçün obyekt bütövlüyü ${evaluation.protectedIntegrityPct}%-ə düşdü.`}
                </li>
                <li>
                  {`${formatClock(evaluation.elapsedSimSeconds)} ərzində ${evaluation.firebreakCellsBuilt * 20}m müdafiə xətti çəkildi; ümumi yanmış sahə ${evaluation.burnedHectares.toFixed(2)} ha təşkil etdi.`}
                </li>
              </ul>
            </div>

            {/* Objectives breakdown + recommendations */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <span className="text-[11px] font-mono uppercase text-text-muted block">
                  Məqsəd Nəticələri
                </span>
                {objectives.map((obj) => (
                  <div
                    key={obj.id}
                    className="flex items-center justify-between text-xs bg-forest-950/60 border border-forest-800 rounded px-2.5 py-1.5"
                  >
                    <span className="text-text-primary truncate pr-2">{obj.titleAz}</span>
                    <span
                      className={[
                        'text-[10px] font-mono shrink-0 flex items-center gap-1',
                        obj.status === 'COMPLETED'
                          ? 'text-emerald-400'
                          : 'text-red-400',
                      ].join(' ')}
                    >
                      {obj.status === 'COMPLETED' && <CheckIcon className="w-3 h-3" />}
                      {obj.status === 'COMPLETED' ? 'UĞURLU' : 'NATAMAM'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-mono uppercase text-text-muted block">
                  Taktiki Tövsiyələr
                </span>
                <div className="space-y-1.5">
                  {evaluation.recommendationsAz.map((rec, idx) => (
                    <p
                      key={idx}
                      className="text-xs text-text-secondary bg-forest-950/60 border border-forest-800 rounded px-3 py-2 leading-snug"
                    >
                      {rec}
                    </p>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-forest-700/50">
              <Button variant="ghost" size="md" onClick={exitScenario}>
                Ssenari Seçiminə Qayıt
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={replayScenario}
                leftIcon={<RotateCcwIcon className="w-4 h-4" />}
                data-testid="scenario-replay-btn"
              >
                Yenidən Oyna
              </Button>
            </div>
          </div>
        </div>
      )}

      <ScenarioGuideModal
        open={guideOpen}
        initialTab={scenario.id}
        onClose={() => setGuideOpen(false)}
        hideStartButton
      />
    </div>
  );
};

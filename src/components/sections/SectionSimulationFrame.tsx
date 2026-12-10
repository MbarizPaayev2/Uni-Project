'use client';

import React, { useEffect, useRef, useState } from 'react';
import type {
  FireIntensityLevel,
  QualityPreset,
  SimulationLifecycleStatus,
  SimulationParams,
} from '@/types';
import { windDirectionToCompassAz } from '@/simulation/wind';
import { Slider } from '@/components/ui/Slider';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import {
  AlertTriangleIcon,
  BrandEmblem,
  CompassIcon,
  RotateCcwIcon,
  WindIcon,
} from '@/components/ui/Icons';
import { useSimulationStore } from '@/store/simulationStore';

export interface SectionSimulationFrameProps {
  isMobile: boolean;
  orbitActive: boolean;
  onToggleOrbit: () => void;
}

const QUALITY_OPTIONS: Array<{ value: QualityPreset; label: string }> = [
  { value: 'low', label: 'Aşağı' },
  { value: 'medium', label: 'Orta' },
  { value: 'high', label: 'Yüksək' },
];

const SPEED_OPTIONS: Array<{ tickRate: number; label: string }> = [
  { tickRate: 1000, label: '0.5×' },
  { tickRate: 500, label: '1×' },
  { tickRate: 250, label: '2×' },
  { tickRate: 125, label: '4×' },
];

const DENSITY_OPTIONS: Array<{
  value: SimulationParams['vegetationDensity'];
  label: string;
}> = [
  { value: 'low', label: 'Seyrək' },
  { value: 'medium', label: 'Orta' },
  { value: 'high', label: 'Sıx' },
];

const INTENSITY_LABELS: Record<
  FireIntensityLevel,
  { text: string; variant: 'safe' | 'warning' | 'fire' }
> = {
  LOW: { text: 'Aşağı', variant: 'safe' },
  MODERATE: { text: 'Orta', variant: 'warning' },
  HIGH: { text: 'Yüksək', variant: 'fire' },
  EXTREME: { text: 'Ekstremal', variant: 'fire' },
};

function getLifecycleBadge(status: SimulationLifecycleStatus): {
  label: string;
  variant: 'safe' | 'fire' | 'warning' | 'muted' | 'info';
} {
  switch (status) {
    case 'running':
      return { label: 'Simulyasiya Aktivdir', variant: 'fire' };
    case 'paused':
      return { label: 'Fasilədə', variant: 'warning' };
    case 'completed':
      return { label: 'Söndü · Tamamlandı', variant: 'muted' };
    case 'error':
      return { label: 'Modul Xətası', variant: 'fire' };
    case 'initializing':
      return { label: 'Hazırlanır', variant: 'muted' };
    default:
      return { label: 'Mühit Hazırdır', variant: 'safe' };
  }
}

export const SectionSimulationFrame: React.FC<SectionSimulationFrameProps> = ({
  isMobile,
  orbitActive,
  onToggleOrbit,
}) => {
  const [mobileParamsOpen, setMobileParamsOpen] = useState(false);
  // Control panel can fold down to a slim bar so the 3D forest stays visible
  const [panelOpen, setPanelOpen] = useState(true);

  const params = useSimulationStore((s) => s.params);
  const setParam = useSimulationStore((s) => s.setParam);
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const setQualityPreset = useSimulationStore((s) => s.setQualityPreset);
  const tickRate = useSimulationStore((s) => s.tickRate);
  const setTickRate = useSimulationStore((s) => s.setTickRate);
  const isRunning = useSimulationStore((s) => s.isRunning);
  const isPaused = useSimulationStore((s) => s.isPaused);
  const hasStarted = useSimulationStore((s) => s.hasStarted);
  const lifecycleStatus = useSimulationStore((s) => s.lifecycleStatus);
  const metrics = useSimulationStore((s) => s.metrics);
  const ignitionMode = useSimulationStore((s) => s.ignitionMode);
  const setIgnitionMode = useSimulationStore((s) => s.setIgnitionMode);
  const startSimulation = useSimulationStore((s) => s.startSimulation);
  const pauseSimulation = useSimulationStore((s) => s.pauseSimulation);
  const resumeSimulation = useSimulationStore((s) => s.resumeSimulation);
  const resetSimulation = useSimulationStore((s) => s.resetSimulation);
  const workerStatus = useSimulationStore((s) => s.workerStatus);
  const workerError = useSimulationStore((s) => s.workerError);
  const retryWorker = useSimulationStore((s) => s.retryWorker);
  const disclaimerAcknowledged = useSimulationStore(
    (s) => s.disclaimerAcknowledged
  );
  const acknowledgeDisclaimer = useSimulationStore(
    (s) => s.acknowledgeDisclaimer
  );

  // Fold the panel away automatically when a run starts (user can reopen it)
  const wasActiveRef = useRef(false);
  const simActive = isRunning && !isPaused;
  useEffect(() => {
    if (simActive && !wasActiveRef.current) setPanelOpen(false);
    wasActiveRef.current = simActive;
  }, [simActive]);

  const statusMeta = getLifecycleBadge(lifecycleStatus);
  const intensityMeta = INTENSITY_LABELS[metrics.intensityLevel];

  const speedChips = (
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] font-mono text-text-muted">Sürət:</span>
      <div
        className="inline-flex bg-forest-950/80 border border-forest-700/50 rounded p-0.5"
        role="group"
        aria-label="Simulyasiya sürəti"
      >
        {SPEED_OPTIONS.map((opt) => (
          <button
            key={opt.tickRate}
            type="button"
            onClick={() => setTickRate(opt.tickRate)}
            className={[
              'px-1.5 py-0.5 text-[10px] font-mono rounded transition-colors',
              tickRate === opt.tickRate
                ? 'bg-fire-600 text-white font-semibold'
                : 'text-text-secondary hover:text-text-primary',
            ].join(' ')}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );

  const handlePrimaryPlayClick = () => {
    if (workerStatus === 'error') {
      retryWorker();
      return;
    }
    if (!isRunning) {
      if (metrics.isCompleted || lifecycleStatus === 'completed') {
        resetSimulation();
      }
      startSimulation();
    } else if (isPaused) {
      resumeSimulation();
    } else {
      pauseSimulation();
    }
  };

  const primaryBtnLabel =
    workerStatus === 'error'
      ? 'Simulyatoru Bərpa Et'
      : !isRunning
      ? metrics.isCompleted
        ? 'Yenidən Başlat'
        : 'Simulyasiyanı Başlat'
      : isPaused
      ? 'Davam Et'
      : 'Fasilə';

  return (
    <section
      id="simulation"
      className="relative w-full min-h-[96vh] scroll-mt-14 pointer-events-none flex flex-col justify-between py-14 sm:py-18 px-3 sm:px-6 lg:px-10"
    >
      {/* Subtle top & bottom atmospheric framing keeping the 3D forest unobstructed */}
      <div
        className="absolute inset-0 pointer-events-none"
        aria-hidden="true"
        style={{
          background:
            'linear-gradient(to bottom, #0a1a0d 0%, rgba(10,26,13,0.06) 13%, rgba(10,26,13,0.0) 50%, rgba(10,26,13,0.08) 87%, #0a1a0d 100%)',
        }}
      />

      {/* ── Top Simulation Header Strip ── */}
      <div className="relative z-20 max-w-7xl w-full mx-auto flex flex-wrap items-center justify-between gap-2.5 pointer-events-auto">
        <div className="bg-[rgba(10,26,13,0.84)] backdrop-blur-hud border border-forest-700/60 rounded-hud px-3.5 py-2.5">
          <span className="text-[11px] font-mono uppercase text-fire-400 block mb-0.5">
            İnteraktiv 3D Meşə Yanğını · Simulyasiya Məkanı
          </span>
          <h2 className="text-lg sm:text-2xl font-bold text-text-primary leading-tight">
            Meşə Yanğınının Yayılma Modeli
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={statusMeta.variant} dot>
            {statusMeta.label}
          </Badge>

          {/* Quality Preset Selector (High / Medium / Low) */}
          <div
            className="inline-flex items-center bg-[rgba(10,26,13,0.88)] border border-forest-700/60 rounded-hud p-0.5"
            role="group"
            aria-label="Qrafik keyfiyyət rejimi"
          >
            {QUALITY_OPTIONS.map((opt) => {
              const active = qualityPreset === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setQualityPreset(opt.value)}
                  className={[
                    'px-2 py-1 text-[11px] font-mono rounded transition-colors',
                    active
                      ? 'bg-forest-500 text-white font-semibold'
                      : 'text-text-secondary hover:text-text-primary',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <Button
            variant={ignitionMode ? 'primary' : 'secondary'}
            size="sm"
            leftIcon={<BrandEmblem className="w-3.5 h-3.5" />}
            onClick={() => setIgnitionMode(!ignitionMode)}
            title="Meşədə kliklədiyiniz nöqtədə yanğın ocağı yaradın"
          >
            {ignitionMode ? 'Ocaq Seçimi: Açıq' : 'Ocaq Yarat'}
          </Button>

          <Button
            variant={orbitActive ? 'primary' : 'secondary'}
            size="sm"
            leftIcon={<CompassIcon className="w-3.5 h-3.5" />}
            onClick={onToggleOrbit}
          >
            {orbitActive ? '3D Kameranı Kilidlə' : '3D Kameranı İdarə Et'}
          </Button>
        </div>
      </div>

      {/* ── Telemetry Bar / Disclaimer (Never covers middle smoke/fire skyline!) ── */}
      <div
        className={[
          'relative z-20 max-w-7xl w-full mx-auto flex flex-col items-center justify-center gap-2',
          !disclaimerAcknowledged ? 'my-auto py-4' : 'mt-2.5 mb-auto',
        ].join(' ')}
      >
        {workerStatus === 'error' && (
          <div
            role="alert"
            className="pointer-events-auto max-w-xl w-full rounded-card border border-red-500/70 bg-[rgba(35,12,12,0.92)] backdrop-blur-hud px-4 py-3 shadow-hud-panel flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangleIcon className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-red-200">
                  Simulyasiya mühərrikində xəta baş verdi
                </p>
                <p className="text-[11px] font-mono text-red-300/90 break-words">
                  {workerError ??
                    'Hesablama modulu dayandırıldı. Yenidən işə salmaq üçün bərpa düyməsini sıxın.'}
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={retryWorker}
              className="shrink-0"
            >
              Simulyatoru Bərpa Et
            </Button>
          </div>
        )}

        {!disclaimerAcknowledged ? (
          /* Verbatim Phase 1 Part 4 §15.4 Disclaimer Overlay */
          <div className="pointer-events-auto max-w-lg w-full rounded-card border border-fire-600/50 bg-[rgba(10,26,13,0.92)] backdrop-blur-hud p-6 space-y-4 shadow-hud-panel">
            <div className="flex items-center gap-2.5 text-fire-400">
              <AlertTriangleIcon className="w-5 h-5 shrink-0" />
              <span className="text-label font-mono uppercase">
                Elmi Dürüstlük və Təhlükəsizlik Bildirişi
              </span>
            </div>
            <p className="text-sm sm:text-base text-text-primary leading-relaxed">
              Bu simulyasiya təhsil məqsədlidir. Real yanğın proqnozu deyil.
              Real fövqəladə hallarda yalnız rəsmi mülki müdafiə orqanlarının
              göstərişlərinə əməl edin.
            </p>
            <div className="flex items-center justify-between gap-4 pt-2 border-t border-forest-700/50">
              <span className="text-[11px] font-mono text-text-muted">
                100×100 Şəbəkə · 2km×2km Təhsil Modeli
              </span>
              <Button variant="primary" size="sm" onClick={acknowledgeDisclaimer}>
                Anladım
              </Button>
            </div>
          </div>
        ) : (
          <div className="pointer-events-none flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-pill border border-forest-700/55 bg-[rgba(10,26,13,0.72)] backdrop-blur-hud">
            {hasStarted || metrics.activeBurningCount > 0 || metrics.burnedCount > 0 ? (
              <>
                <span className="text-[11px] font-mono text-text-primary tabular-nums">
                  Zaman: <strong className="text-fire-400">{metrics.elapsedSimSeconds.toFixed(1)}s</strong>
                </span>
                <span className="text-forest-600">·</span>
                <span className="text-[11px] font-mono text-text-secondary tabular-nums">
                  Aktiv ocaq: <strong className="text-fire-400">{metrics.activeBurningCount}</strong>
                </span>
                <span className="text-forest-600">·</span>
                <span className="text-[11px] font-mono text-text-secondary tabular-nums">
                  Sahə: <strong className="text-text-primary">{metrics.areaBurnedHectares.toFixed(2)} ha</strong>
                </span>
                <span className="text-forest-600 hidden sm:inline">·</span>
                <span className="text-[11px] font-mono text-text-secondary hidden sm:inline-flex items-center gap-1.5">
                  Şiddət:
                  <Badge variant={intensityMeta.variant}>{intensityMeta.text}</Badge>
                </span>
              </>
            ) : (
              <span className="text-[11px] font-mono text-text-secondary text-center">
                {ignitionMode
                  ? 'Yanğın başlatmaq üçün 3D meşə səthinə klikləyin'
                  : orbitActive
                  ? isMobile
                    ? 'Barmaqla fırladın · İki barmaqla yaxınlaşdırın'
                    : 'Sürükləyin: fırlat · Təkər: yaxınlaşdır · Ocaq üçün "Ocaq Yarat" seçin'
                  : 'Simulyasiyanı başlatmaq üçün "Başlat" düyməsini basın və ya "Ocaq Yarat" seçin'}
              </span>
            )}
          </div>
        )}
      </div>

      {/* ── Bottom HUD Controls + Persistent Disclaimer Badge ── */}
      <div className="relative z-20 w-full flex flex-col lg:flex-row gap-3 items-stretch lg:items-end justify-between">
        <div className={['pointer-events-auto w-full shrink-0', panelOpen ? 'lg:w-[440px]' : 'lg:w-auto'].join(' ')}>
          {!panelOpen ? (
            /* ── Folded: slim bar with the essentials ── */
            <div
              className="flex items-center gap-2 bg-[rgba(10,26,13,0.88)] backdrop-blur-hud border border-[rgba(45,106,79,0.45)] rounded-hud shadow-hud-panel px-2.5 py-2"
              role="complementary"
              aria-label="Simulyasiya İdarəetməsi"
            >
              <Button variant="primary" size="sm" onClick={handlePrimaryPlayClick} className="min-w-[92px]">
                {primaryBtnLabel}
              </Button>
              <button
                type="button"
                onClick={() => resetSimulation()}
                title="Sıfırla"
                aria-label="Sıfırla"
                className="p-1.5 rounded text-text-secondary hover:text-text-primary hover:bg-forest-800/60"
              >
                <RotateCcwIcon className="w-3.5 h-3.5" />
              </button>
              {!isMobile && speedChips}
              <span className="hidden xl:inline-flex items-center gap-1 px-1 text-[11px] font-mono text-text-muted tabular-nums whitespace-nowrap">
                <WindIcon className="w-3 h-3" />
                {params.windSpeed} km/s · {params.temperature}°C · {params.humidity}%
              </span>
              <button
                type="button"
                onClick={() => setPanelOpen(true)}
                aria-expanded={false}
                className="ml-auto inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono rounded border border-forest-700/60 bg-forest-900/70 text-text-secondary hover:text-text-primary"
              >
                Parametrlər
                <ChevronIcon up />
              </button>
            </div>
          ) : (
          <div
            className="bg-[rgba(10,26,13,0.88)] backdrop-blur-hud border border-[rgba(45,106,79,0.45)] rounded-hud shadow-hud-panel"
            role="complementary"
            aria-label="Simulyasiya İdarəetməsi"
          >
            <div className="flex items-center justify-between px-3.5 py-2 border-b border-[rgba(45,106,79,0.3)]">
              <span className="text-label font-mono text-text-secondary uppercase tracking-widest">
                Simulyasiya İdarəetməsi
              </span>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                aria-expanded={true}
                title="Paneli kiçilt"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-mono rounded text-text-secondary hover:text-text-primary hover:bg-forest-800/60"
              >
                Kiçilt
                <ChevronIcon />
              </button>
            </div>
            <div className="p-3.5 space-y-3">
              {/* Primary Lifecycle Buttons + Speed */}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handlePrimaryPlayClick}
                  className="flex-1 min-w-[130px]"
                >
                  {primaryBtnLabel}
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<RotateCcwIcon className="w-3.5 h-3.5" />}
                  onClick={() => resetSimulation()}
                >
                  Sıfırla
                </Button>
              </div>

              {/* Speed & Vegetation Density Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {speedChips}

                {isMobile && (
                  <button
                    type="button"
                    onClick={() => setMobileParamsOpen((v) => !v)}
                    className="px-2.5 py-1 text-[11px] font-mono rounded border border-forest-700/60 bg-forest-900/70 text-text-secondary hover:text-text-primary"
                  >
                    {mobileParamsOpen ? 'Parametrləri Gizlət' : 'Mühit Parametrləri'}
                  </button>
                )}
              </div>

              {/* Environmental Parameters (collapsed by default on mobile so 3D view stays open) */}
              {(!isMobile || mobileParamsOpen) && (
                <div className="space-y-2.5 pt-2 border-t border-forest-700/40">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Slider
                      label="Külək Sürəti"
                      value={params.windSpeed}
                      min={0}
                      max={50}
                      unit=" km/s"
                      onChange={(v) => setParam('windSpeed', v)}
                    />
                    <Slider
                      label="Külək İstiqaməti"
                      value={params.windDirection}
                      min={0}
                      max={355}
                      step={5}
                      formatValue={(deg) =>
                        `${deg}° · ${windDirectionToCompassAz(deg)}`
                      }
                      onChange={(v) => setParam('windDirection', v)}
                    />
                    <Slider
                      label="Temperatur"
                      value={params.temperature}
                      min={10}
                      max={45}
                      unit="°C"
                      onChange={(v) => setParam('temperature', v)}
                    />
                    <Slider
                      label="Nisbi Rütubət"
                      value={params.humidity}
                      min={0}
                      max={100}
                      unit="%"
                      onChange={(v) => setParam('humidity', v)}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <Slider
                      label="Yanacaq Nəmliyi (FMC)"
                      value={params.fuelMoisture}
                      min={5}
                      max={30}
                      unit="%"
                      onChange={(v) => setParam('fuelMoisture', v)}
                    />

                    <div className="flex flex-col gap-1.5">
                      <span className="text-label text-text-secondary font-medium">
                        Bitki Sıxlığı
                      </span>
                      <div
                        className="inline-flex bg-forest-950/80 border border-forest-700/50 rounded p-0.5"
                        role="group"
                        aria-label="Bitki sıxlığı"
                      >
                        {DENSITY_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setParam('vegetationDensity', opt.value)}
                            className={[
                              'flex-1 py-1 text-[11px] font-mono rounded transition-colors',
                              params.vegetationDensity === opt.value
                                ? 'bg-forest-500 text-white font-semibold'
                                : 'text-text-secondary hover:text-text-primary',
                            ].join(' ')}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-forest-700/40 flex items-center justify-between text-[11px] font-mono text-text-muted">
                <span>100×100 Şəbəkə · 2km×2km</span>
                <span>
                  {isMobile ? 'Mobil Optimizasiya' : `${tickRate}ms / addım`}
                </span>
              </div>
            </div>
          </div>
          )}
        </div>

        <div className="flex flex-col items-start lg:items-end justify-end gap-2 pointer-events-none">
          {disclaimerAcknowledged && (
            <div className="pointer-events-auto bg-[rgba(10,26,13,0.82)] backdrop-blur-hud border border-forest-700/50 rounded-hud px-3.5 py-2 max-w-md">
              <p className="text-[11px] text-text-secondary leading-snug">
                Təhsil məqsədli simulyasiyadır — real yanğın proqnozu deyil. Real
                təhlükədə 112 və rəsmi MM göstərişlərini izləyin.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

const ChevronIcon: React.FC<{ up?: boolean }> = ({ up = false }) => (
  <svg
    viewBox="0 0 24 24"
    className="w-3.5 h-3.5"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ transform: up ? 'rotate(180deg)' : undefined }}
  >
    <path d="M6 9l6 6 6-6" />
  </svg>
);

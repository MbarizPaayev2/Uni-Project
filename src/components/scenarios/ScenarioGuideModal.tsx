'use client';

import React, { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckIcon,
  CompassIcon,
  ShieldIcon,
  WindIcon,
} from '@/components/ui/Icons';
import { SCENARIO_DEFINITIONS } from '@/scenarios/definitions';
import type { ScenarioDifficulty } from '@/scenarios/types';
import { useScenarioStore } from '@/store/scenarioStore';
import { ScenarioGuideTacticalMap } from './ScenarioGuideTacticalMap';

export type GuideTabId = 'overview' | string;

interface ScenarioWalkthroughStep {
  stepNumber: number;
  titleAz: string;
  actionAz: string;
  tipAz?: string;
}

interface ScenarioWalkthroughData {
  scenarioId: string;
  code: string;
  difficulty: ScenarioDifficulty;
  titleAz: string;
  summaryAz: string;
  windAndThreatAz: string;
  steps: ScenarioWalkthroughStep[];
  watchOutAz: string;
  winConditionAz: string;
}

const DIFFICULTY_BADGE: Record<
  ScenarioDifficulty,
  { labelAz: string; variant: 'safe' | 'warning' | 'fire' | 'info' }
> = {
  EASY: { labelAz: 'ASAN', variant: 'safe' },
  MEDIUM: { labelAz: 'ORTA', variant: 'warning' },
  HARD: { labelAz: 'ÇƏTİN', variant: 'fire' },
  EXPERT: { labelAz: 'EKSPERT', variant: 'fire' },
};

export const SCENARIO_WALKTHROUGHS: ScenarioWalkthroughData[] = [
  {
    scenarioId: 'scenario-forest-edge',
    code: 'MS-01',
    difficulty: 'EASY',
    titleAz: 'Meşə Kənarı Təcili Müdaxiləsi',
    summaryAz:
      'Mərkəzdəki tək alov ocağı (45,45) cənub-qərb küləyi ilə şimaldakı Meşəbəyi Düşərgəsinə (49,35) doğru irəliləyir. Su və zolaq resursu boldur — öyrənmək üçün ideal ssenaridir.',
    windAndThreatAz:
      'Başlanğıc külək: 20 km/s · 28° (Şimal-Şərq). Alov düz Şimal Müdafiə Zolağına (sətir 40) doğru gedir.',
    steps: [
      {
        stepNumber: 1,
        titleAz: 'Şimal Müdafiə Zolağını Qazın (0–15 san)',
        actionAz:
          'Alət [3] (Müdafiə Zolağı) seçin. Xəritədə və ya 3D meşədə mavi xəttin sol ucuna (42,40), sonra sağ ucuna (52,40) klikləyin. Və ya sadəcə "Dəhlizi Qaz (Demo)" düyməsinə basın.',
        tipAz: 'Məqsəd dəhlizin ən azı 55%-ni qazmaqdır — bu, alovun düşərgəyə keçməsini kəsir.',
      },
      {
        stepNumber: 2,
        titleAz: 'Alovun Şimal Cəbhəsinə Su Atın (15–35 san)',
        actionAz:
          'Alət [2] (Su Müdaxiləsi) seçin və alovun yuxarı (şimal) kənarına birbaşa klikləyin. Mini-xəritənin üzərinə klikləyərək də dəqiq su ata bilərsiniz.',
        tipAz: '22-ci saniyədə külək 42° istiqamətinə dönür — sağ (şərq) cinaha diqqət edin.',
      },
      {
        stepNumber: 3,
        titleAz: 'Qalan Ocaqları Söndürün və Sabitləşdirin',
        actionAz:
          'Zolaq xətti hazır olduqdan sonra qalan yanan hüceyrələri su ilə söndürün (və ya "Cəbhəyə Su At (Demo)" istifadə edin).',
        tipAz: 'Aktiv yanan hüceyrələr 3 və ya daha az olduqda 8 saniyəlik sabitləşmə sayğacı başlayır.',
      },
    ],
    watchOutAz:
      'Meşəbəyi Düşərgəsinin (49,35) bütövlüyü 92%-dən aşağı düşməməlidir. Yanmış sahəni 3.5 ha altında saxlasanız əlavə 10 bal qazanırsınız.',
    winConditionAz:
      'Düşərgə qorunur (≥92%) + Şimal zolağı ≥55% + Aktiv alov ≤3 hüceyrə (8 san sabit).',
  },
  {
    scenarioId: 'scenario-wind-wildfire',
    code: 'MS-02',
    difficulty: 'MEDIUM',
    titleAz: 'Küləklə Sürətlənən Yanğın',
    summaryAz:
      'Qərb yoxuşunda (38,42) başlayan yanğın güclü cənub-şərq küləyi ilə əvvəlcə Nasos Stansiyasına (46,47), ardınca isə Dəmirçi Kəndinə (52,52) doğru qovulur.',
    windAndThreatAz:
      'Başlanğıc külək: 29 km/s · 132° (Cənub-Şərq). 20-ci saniyədə külək 37 km/saata qalxır və qığılcım sıçrayışı artır!',
    steps: [
      {
        stepNumber: 1,
        titleAz: 'Diaqonal Kəsici Xətti Dərhal Qazın (0–15 san)',
        actionAz:
          'Külək çox güclüdür, vaxt itirməyin! [3] aləti ilə diaqonal mavi dəhlizi — (40,48) nöqtəsindən (46,40) nöqtəsinə qədər qazın (və ya "Dəhlizi Qaz (Demo)" basın).',
        tipAz: '60% zolaq örtüyü Nasos Stansiyasından əvvəl əsas maneə yaradır.',
      },
      {
        stepNumber: 2,
        titleAz: 'Nasos Stansiyasının Qarşısını Su ilə Soyudun (15–40 san)',
        actionAz:
          '[2] Su alətini seçin və xüsusilə Nasos Stansiyasına (46,47 — sarı halqa) yaxınlaşan qığılcımların üstünə su atın.',
        tipAz: '20-ci saniyədə külək 37 km/saata çatanda bəzi qığılcımlar zolaqdan atlaya bilər — dərhal su ilə söndürün.',
      },
      {
        stepNumber: 3,
        titleAz: 'Kənd İstiqamətini Qapayın və Alovu Sabitləşdirin',
        actionAz:
          'Zolaq xəttinin arxasında qalan ocaqları su ilə təmizləyin. Stansiya (≥85%) və Dəmirçi Kəndi (≥92%) zərər görməməlidir.',
        tipAz: 'Mini-xəritədə qırmızı nöqtələri izləyərək birbaşa xəritə üzərindən su ata bilərsiniz.',
      },
    ],
    watchOutAz:
      '20-ci saniyədə külək həmləsi (37 km/s) zamanı Nasos Stansiyası ən həssas hədəfdir. Su soyutma vaxtı (cooldown) 1.5 saniyədir.',
    winConditionAz:
      'Nasos Stansiyası ≥85% + Dəmirçi Kəndi ≥92% + Diaqonal zolaq ≥60% + Aktiv alov ≤3 (9 san sabit).',
  },
  {
    scenarioId: 'scenario-dry-crisis',
    code: 'MS-03',
    difficulty: 'HARD',
    titleAz: 'Quraq Meşə Böhranı',
    summaryAz:
      '41°C istilik və 7% yanacaq nəmliyində yanğın çox sürətli yayılır, su ehtiyatı isə məhduddur (80 vahid, yavaş dolur). Qərbdəki Sıldırım Yarğan qırmızı təcrid zonasıdır.',
    windAndThreatAz:
      'Başlanğıc külək: 24 km/s · 205° (Cənub-Qərb). 18-ci saniyədə istilik 44°C, külək 30 km/s olur. 42-ci saniyədə (56,42) nöqtəsində 2-ci qığılcım ocağı yaranır!',
    steps: [
      {
        stepNumber: 1,
        titleAz: 'Qoruq Tampon Zolağını Qazın (0–18 san)',
        actionAz:
          '[3] aləti ilə (50,44)–(61,44) mavi dəhlizini qazın (və ya "Dəhlizi Qaz (Demo)" basın). Zolaq Nadir Flora Qoruğu (52,49) və Rabitə Qülləsini (59,50) şimaldan qoruyur.',
        tipAz: 'Qırmızı təcrid zonasına (47,41 — Sıldırım Yarğan) zolaq çəkməyə çalışmayın, ora qadağandır.',
      },
      {
        stepNumber: 2,
        titleAz: 'Suyu Qənaətlə İdarə Edin (18–42 san)',
        actionAz:
          'Bu ssenaridə su ehtiyatı azdır (bonus üçün 15% su saxlamaq tələb olunur). Yalnız zolağa yaxınlaşan təhlükəli cəbhələrə su atın, boş yerlərə sərf etməyin.',
        tipAz: '18-ci saniyədə temperatur 44°C-yə qalxır — alovun sürəti artır.',
      },
      {
        stepNumber: 3,
        titleAz: '42-ci Saniyədəki İkinci Ocağa Müdaxilə Edin',
        actionAz:
          '42-ci saniyədə (56,42) koordinatında yeni qığılcım ocağı alışacaq. Dərhal [2] Su ilə həmin ocağı Rabitə Qülləsinə çatmadan söndürün.',
        tipAz: 'Zolaq ≥65% tamamlandıqdan sonra aktiv alovu ≤3 hüceyrəyə endirib 10 saniyə sabit saxlayın.',
      },
    ],
    watchOutAz:
      'Su ehtiyatını tam sıfırlamayın! Bonus bal üçün ən azı 15% su saxlayın və 42-ci saniyədəki ikinci qığılcımı gözdən qaçırmayın.',
    winConditionAz:
      'Flora Qoruğu ≥92% + Rabitə Qülləsi ≥86% + Tampon zolaq ≥65% + Aktiv alov ≤3 (10 san sabit).',
  },
  {
    scenarioId: 'scenario-multi-ignition',
    code: 'MS-04',
    difficulty: 'EXPERT',
    titleAz: 'Çoxocaqlı Fövqəladə Hadisə',
    summaryAz:
      'Şimalda eyni vaxtda 3 ayrı ildırım ocağı (41,39 · 58,40 · 50,43) yanır. Cənub küləyi onları birləşdirib MM Qərargahına (45,53) və Yaşayış Massivinə (52,56) doğru aparır.',
    windAndThreatAz:
      'Başlanğıc külək: 28 km/s · 180° (Cənub). 22-ci saniyədə külək 34 km/s · 162° dönür; 45-ci saniyədə şərqdə (54,45) 4-cü ocaq alışır!',
    steps: [
      {
        stepNumber: 1,
        titleAz: 'Əsas Cənub Müdafiə Xəttini Çəkin (0–20 san)',
        actionAz:
          '3 ocağı tək-tək söndürməyə çalışmayın — əvvəlcə [3] ilə (43,49)–(57,49) arasındakı uzun mavi səddi qazın (və ya "Dəhlizi Qaz (Demo)" basın).',
        tipAz: 'Bu xətt həm MM Qərargahını (45,53), həm də Yaşayış Massivini (52,56) qoruyan əsas qalxandır.',
      },
      {
        stepNumber: 2,
        titleAz: 'Mərkəz və Qərb Cinahını Su ilə Yavaşladın (20–45 san)',
        actionAz:
          '22-ci saniyədə külək 162°-yə (Cənub-Şərq) dönür. [2] Su ilə əvvəl MM Qərargahına yaxın mərkəzi/qərbi cəbhəni soyudun.',
        tipAz: 'T (Top-Down) düyməsini basaraq yuxarıdan baxışa keçsəniz, 3 ocağın hamısını eyni anda rahat görəcəksiniz.',
      },
      {
        stepNumber: 3,
        titleAz: '45-ci Saniyədəki 4-cü Ocağı Bağlayın və Helikopter Dəstəyi Çağırın',
        actionAz:
          '45-ci saniyədə şərqdə (54,45) yeni ocaq yaranır. Paneldəki "🚁 Helikopter" düyməsi ilə eyni anda 3 cəbhəyə havadan su bombası ata bilərsiniz; aktiv alovu ≤5 hüceyrəyə endirib 10 saniyə saxlayın.',
        tipAz: 'Yanmış sahəni 9.0 ha altında saxlasanız əlavə 10 bal qazanacaqsınız.',
      },
    ],
    watchOutAz:
      '4-cü ocaq (45-ci saniyə) müdafiə xəttinin şərq kənarını aşmağa çalışır. Yaşayış Massivi ≥90% və Qərargah ≥85% qorunmalıdır.',
    winConditionAz:
      'Yaşayış Massivi ≥90% + MM Qərargahı ≥85% + Əsas xətt ≥65% + Aktiv alov ≤5 (10 san sabit).',
  },
];

interface ScenarioGuideModalProps {
  open: boolean;
  initialTab?: GuideTabId;
  onClose: () => void;
  onStartScenario?: (scenarioId: string) => void;
  hideStartButton?: boolean;
}

export const ScenarioGuideModal: React.FC<ScenarioGuideModalProps> = ({
  open,
  initialTab = 'overview',
  onClose,
  onStartScenario,
  hideStartButton = false,
}) => {
  const [activeTab, setActiveTab] = useState<GuideTabId>(initialTab);
  const [demoStep, setDemoStep] = useState<number>(1);
  const [autoPlay, setAutoPlay] = useState<boolean>(true);
  const startPracticalDemo = useScenarioStore((s) => s.startPracticalDemo);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setDemoStep(1);
      setAutoPlay(true);
    }
  }, [open, initialTab]);

  useEffect(() => {
    setDemoStep(1);
  }, [activeTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  const selectedWalkthrough = SCENARIO_WALKTHROUGHS.find(
    (w) => w.scenarioId === activeTab
  );
  const selectedDef = selectedWalkthrough
    ? SCENARIO_DEFINITIONS.find((s) => s.id === selectedWalkthrough.scenarioId)
    : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
      data-testid="scenario-guide-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-card border border-forest-600/70 bg-[rgba(10,24,13,0.97)] shadow-hud-panel overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-forest-700/60 bg-forest-950/80">
          <div className="flex items-center gap-2.5">
            <CompassIcon className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-text-primary">
                Ssenari Taktiki Bələdçisi (Addım-addım İzah)
              </h2>
              <p className="text-[11px] font-mono text-text-muted">
                Hər bir missiyanı necə keçmək lazım olduğunu tək-tək öyrənin
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            data-testid="guide-close-btn"
          >
            Bağla [Esc]
          </Button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-forest-800/80 bg-forest-950/60 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            data-testid="guide-tab-overview"
            className={`px-3 py-1.5 rounded text-xs font-mono transition-colors shrink-0 border ${
              activeTab === 'overview'
                ? 'bg-amber-500/20 border-amber-400/70 text-amber-200 font-semibold'
                : 'bg-forest-900/50 border-forest-800 text-text-secondary hover:text-text-primary'
            }`}
          >
            Ümumi Qaydalar
          </button>
          {SCENARIO_WALKTHROUGHS.map((w) => {
            const active = activeTab === w.scenarioId;
            return (
              <button
                key={w.scenarioId}
                type="button"
                onClick={() => setActiveTab(w.scenarioId)}
                data-testid={`guide-tab-${w.scenarioId}`}
                className={`px-3 py-1.5 rounded text-xs font-mono transition-colors shrink-0 border flex items-center gap-1.5 ${
                  active
                    ? 'bg-fire-500/20 border-fire-400/70 text-fire-200 font-semibold'
                    : 'bg-forest-900/50 border-forest-800 text-text-secondary hover:text-text-primary'
                }`}
              >
                <span>{w.code}</span>
                <span className="hidden sm:inline opacity-80">
                  · {DIFFICULTY_BADGE[w.difficulty].labelAz}
                </span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'overview' || !selectedWalkthrough ? (
            <div className="space-y-5">
              {/* Core 3-step loop */}
              <div className="rounded-hud border border-amber-500/40 bg-amber-950/20 p-4 space-y-3">
                <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                  <ShieldIcon className="w-4 h-4" />
                  Bütün Ssenarilərin Əsas Qalibiyyət Formulu (3 Addım)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="rounded bg-forest-950/80 border border-forest-700/60 p-3 space-y-1.5">
                    <span className="font-mono font-bold text-amber-300 block">
                      1. Əvvəl Zolaq Qaz [3]
                    </span>
                    <p className="text-text-secondary leading-relaxed">
                      Alov qorunan obyektə çatmadan yolunu kəsin. <b>[3]</b> seçin,
                      xəritədəki <b>mavi dəhlizin</b> bir ucuna, sonra digər ucuna
                      klikləyin — torpaq xəndəyi avtomatik qazılacaq.
                    </p>
                  </div>
                  <div className="rounded bg-forest-950/80 border border-forest-700/60 p-3 space-y-1.5">
                    <span className="font-mono font-bold text-sky-300 block">
                      2. Sonra Su At [2]
                    </span>
                    <p className="text-text-secondary leading-relaxed">
                      <b>[2]</b> seçib birbaşa 3D meşədəki alova və ya sağ küncdəki
                      <b> Taktiki Mini-Xəritənin</b> üzərinə klikləyin. Suyu küləyin
                      alovu apardığı ön cəbhəyə vurun!
                    </p>
                  </div>
                  <div className="rounded bg-forest-950/80 border border-forest-700/60 p-3 space-y-1.5">
                    <span className="font-mono font-bold text-emerald-300 block">
                      3. Sabitləşməni Gözlə
                    </span>
                    <p className="text-text-secondary leading-relaxed">
                      Müdafiə zolağı qazıldıqdan və aktiv alov sayı həddən (3–4
                      hüceyrə) aşağı düşdükdən sonra 8–10 saniyəlik{' '}
                      <b>Sabitləşmə Sayğacı</b> dolur və missiya qalibiyyətlə bitir.
                    </p>
                  </div>
                </div>
              </div>

              {/* Controls & Shortcuts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-hud border border-forest-700/60 bg-forest-950/75 p-4 space-y-2.5">
                  <h4 className="font-mono uppercase tracking-wider text-fire-400 text-[11px]">
                    Klaviatura və İdarəetmə Qısayolları
                  </h4>
                  <ul className="space-y-1.5 text-text-secondary">
                    <li className="flex justify-between gap-2">
                      <span>Kamera (Baxış) rejimi</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-forest-900 border border-forest-700 font-mono text-text-primary">
                        1
                      </kbd>
                    </li>
                    <li className="flex justify-between gap-2">
                      <span>Su Müdaxiləsi aləti</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-forest-900 border border-forest-700 font-mono text-sky-300">
                        2
                      </kbd>
                    </li>
                    <li className="flex justify-between gap-2">
                      <span>Müdafiə Zolağı (Xəndək) aləti</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-forest-900 border border-forest-700 font-mono text-amber-300">
                        3
                      </kbd>
                    </li>
                    <li className="flex justify-between gap-2">
                      <span>Yuxarıdan Taktiki Baxış (Top-Down)</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-forest-900 border border-forest-700 font-mono text-text-primary">
                        T
                      </kbd>
                    </li>
                    <li className="flex justify-between gap-2">
                      <span>Fasilə / Davam Et</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-forest-900 border border-forest-700 font-mono text-text-primary">
                        Space
                      </kbd>
                    </li>
                  </ul>
                </div>

                <div className="rounded-hud border border-forest-700/60 bg-forest-950/75 p-4 space-y-2.5">
                  <h4 className="font-mono uppercase tracking-wider text-emerald-400 text-[11px]">
                    İşi Asanlaşdıran 3 Köməkçi Funksiya
                  </h4>
                  <ul className="space-y-2 text-text-secondary leading-relaxed">
                    <li>
                      • <b>0.5× Yavaş Sürət:</b> Yuxarı paneldən simulyasiya sürətini{' '}
                      <span className="font-mono text-text-primary">0.5×</span>{' '}
                      edərək alovun yayılmasını yavaşlada bilərsiniz.
                    </li>
                    <li>
                      • <b>Mini-Xəritədən Klik:</b> 3D kameranı döndərmədən birbaşa
                      sağ küncdəki mini-xəritəyə klikləyib su atmaq və zolaq qazmaq
                      olar.
                    </li>
                    <li>
                      • <b>1-Klik Demo Köməkçiləri:</b> Alət panelindəki{' '}
                      <span className="text-amber-300 font-semibold">
                        Dəhlizi Qaz (Demo)
                      </span>{' '}
                      və{' '}
                      <span className="text-sky-300 font-semibold">
                        Cəbhəyə Su At (Demo)
                      </span>{' '}
                      düymələri həmin addımı avtomatik icra edir.
                    </li>
                  </ul>
                </div>
              </div>

              {/* Quick jump to each scenario */}
              <div className="space-y-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-text-muted block">
                  Ssenarilərin Tək-Tək İzahına Keçin:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SCENARIO_WALKTHROUGHS.map((w) => {
                    const diff = DIFFICULTY_BADGE[w.difficulty];
                    return (
                      <button
                        key={w.scenarioId}
                        type="button"
                        onClick={() => setActiveTab(w.scenarioId)}
                        className="text-left rounded-hud border border-forest-700/60 hover:border-fire-500/60 bg-forest-950/70 p-3 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-fire-400">
                              {w.code}
                            </span>
                            <Badge variant={diff.variant} className="text-[9px]">
                              {diff.labelAz}
                            </Badge>
                          </div>
                          <p className="text-xs font-semibold text-text-primary mt-1">
                            {w.titleAz}
                          </p>
                        </div>
                        <ArrowRightIcon className="w-4 h-4 text-text-muted shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Scenario Title & Summary */}
              <div className="rounded-hud border border-forest-700/60 bg-forest-950/80 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-fire-400">
                      {selectedWalkthrough.code}
                    </span>
                    <Badge variant={DIFFICULTY_BADGE[selectedWalkthrough.difficulty].variant}>
                      {DIFFICULTY_BADGE[selectedWalkthrough.difficulty].labelAz}
                    </Badge>
                    {selectedDef && (
                      <span className="text-[11px] font-mono text-text-muted">
                        · {selectedDef.locationAz}
                      </span>
                    )}
                  </div>
                  {selectedDef && (
                    <span className="text-[11px] font-mono text-text-muted">
                      Müddət: {selectedDef.estimatedDurationLabel}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-text-primary">
                  {selectedWalkthrough.titleAz}
                </h3>
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  {selectedWalkthrough.summaryAz}
                </p>
                <div className="mt-2 rounded bg-forest-900/70 border border-forest-700/50 px-3 py-2 text-xs font-mono text-sky-200 flex items-center gap-2">
                  <WindIcon className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>{selectedWalkthrough.windAndThreatAz}</span>
                </div>
              </div>

              {/* Interactive Animated Tactical Map */}
              {selectedDef && (
                <ScenarioGuideTacticalMap
                  scenario={selectedDef}
                  activeStep={demoStep}
                  autoPlay={autoPlay}
                  onSelectStep={(step) => {
                    setAutoPlay(false);
                    setDemoStep(step);
                  }}
                  onToggleAutoPlay={() => setAutoPlay((v) => !v)}
                />
              )}

              {/* Step-by-step Instructions */}
              <div className="space-y-2.5">
                <span className="text-[11px] font-mono uppercase tracking-wider text-amber-300 block">
                  Addım-Addım Həll Planı (Addıma klikləyib sxemdə izləyin)
                </span>
                {selectedWalkthrough.steps.map((step) => {
                  const isStepActive = demoStep === step.stepNumber;
                  return (
                  <button
                    type="button"
                    key={step.stepNumber}
                    onClick={() => {
                      setAutoPlay(false);
                      setDemoStep(step.stepNumber);
                    }}
                    className={`w-full text-left rounded-hud border p-3.5 flex gap-3 transition-colors ${
                      isStepActive
                        ? 'border-fire-400/80 bg-fire-950/35'
                        : 'border-forest-700/60 bg-forest-950/75 hover:border-forest-500'
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-full font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 border ${
                      isStepActive
                        ? 'bg-fire-500 text-white border-fire-300'
                        : 'bg-fire-500/20 border-fire-400/60 text-fire-300'
                    }`}>
                      {step.stepNumber}
                    </div>
                    <div className="space-y-1 flex-1">
                      <h4 className="text-sm font-semibold text-text-primary">
                        {step.titleAz}
                      </h4>
                      <p className="text-xs text-text-secondary leading-relaxed">
                        {step.actionAz}
                      </p>
                      {step.tipAz && (
                        <p className="text-[11px] text-amber-300/90 bg-amber-950/30 border border-amber-500/30 rounded px-2.5 py-1 mt-1.5">
                          💡 İpucu: {step.tipAz}
                        </p>
                      )}
                    </div>
                  </button>
                  );
                })}
              </div>

              {/* Watch out & Win condition */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-hud border border-red-500/40 bg-red-950/25 p-3 space-y-1">
                  <span className="font-mono font-bold text-red-300 flex items-center gap-1.5">
                    <AlertTriangleIcon className="w-3.5 h-3.5" />
                    Diqqət Edilməli Məqam
                  </span>
                  <p className="text-text-secondary leading-relaxed">
                    {selectedWalkthrough.watchOutAz}
                  </p>
                </div>
                <div className="rounded-hud border border-emerald-500/40 bg-emerald-950/25 p-3 space-y-1">
                  <span className="font-mono font-bold text-emerald-300 flex items-center gap-1.5">
                    <CheckIcon className="w-3.5 h-3.5" />
                    Qalibiyyət Şərti
                  </span>
                  <p className="text-text-secondary leading-relaxed">
                    {selectedWalkthrough.winConditionAz}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-forest-700/60 bg-forest-950/90">
          <span className="text-[11px] font-mono text-text-muted">
            {selectedWalkthrough
              ? `${selectedWalkthrough.code} bələdçisi · ESC ilə bağlayın`
              : 'Ümumi taktikalar · Yuxarıdan istədiyiniz ssenarini seçin'}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Bağla
            </Button>
            {selectedWalkthrough && (
              <Button
                variant="secondary"
                size="sm"
                data-testid="guide-live-demo-btn"
                onClick={() => {
                  onClose();
                  startPracticalDemo(selectedWalkthrough.scenarioId);
                }}
              >
                ▶ 3D Canlı Demo İzlə
              </Button>
            )}
            {!hideStartButton && selectedWalkthrough && onStartScenario && (
              <Button
                variant="primary"
                size="sm"
                data-testid="guide-start-scenario-btn"
                rightIcon={<ArrowRightIcon className="w-3.5 h-3.5" />}
                onClick={() => {
                  onClose();
                  onStartScenario(selectedWalkthrough.scenarioId);
                }}
              >
                {selectedWalkthrough.code} Ssenarisinə Başla
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

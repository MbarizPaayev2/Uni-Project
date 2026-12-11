// ============================================================
// Documentary Caption Script & Cue Timeline
// Civil Defense: THE LAST EMBER (200.0s / 8 Acts)
// Synchronized with visual action across Acts 1–7.
// ============================================================

export type NarrationSpeaker = 'narrator' | 'dispatcher';

export interface NarrationCue {
  id: string;
  startSec: number;
  endSec: number;
  speaker: NarrationSpeaker;
  textAz: string;
  durationSec: number;
}

export const NARRATION_CUES: readonly NarrationCue[] = [
  {
    id: 'act1_opening',
    startSec: 4.2,
    endSec: 13.49,
    durationSec: 9.29,
    speaker: 'narrator',
    textAz:
      'Səhər sükutu içində nəfəs alan bu yaşıl meşə — illərin əmanətidir. Hər şeyin taleyi isə bircə anlıq məsuliyyətdən asılıdır.',
  },
  {
    id: 'act2_family',
    startSec: 27.0,
    endSec: 36.0,
    durationSec: 9.0,
    speaker: 'narrator',
    textAz:
      'Şəhərdən uzaqlaşan ailə meşə talasında istirahət üçün dayanır. Əşyalar açılır, sakit bir gün başlayır.',
  },
  {
    id: 'act3_cleanup',
    startSec: 62.0,
    endSec: 70.42,
    durationSec: 8.42,
    speaker: 'narrator',
    textAz:
      'Gün sona çatır. Ailə əşyalarını toplayıb yola düşür — lakin ocaqdakı közlər tam söndürülmədən tərk edilir.',
  },
  {
    id: 'act3_embers',
    startSec: 81.5,
    endSec: 88.77,
    durationSec: 7.27,
    speaker: 'narrator',
    textAz:
      'Avtomobil uzaqlaşır. Sönmüş görünən közlərin altında isə hələ də gizli istilik qalır.',
  },
  {
    id: 'act4_spark',
    startSec: 96.0,
    endSec: 105.5,
    durationSec: 9.5,
    speaker: 'narrator',
    textAz:
      'Külək güclənir. Bir köz quru otların üzərinə düşür — tüstü qalxır və ilk alov doğulur.',
  },
  {
    id: 'act5_wildfire',
    startSec: 115.5,
    endSec: 123.52,
    durationSec: 8.02,
    speaker: 'narrator',
    textAz:
      'Alov bir neçə dəqiqə ərzində quru yamacla yuxarı yayılır. Tüstü sütunu göyə ucalır, meşə təhlükə altındadır.',
  },
  {
    id: 'act6_station_dispatch',
    startSec: 151.9,
    endSec: 157.47,
    durationSec: 5.57,
    speaker: 'dispatcher',
    textAz:
      '112, Dağ məntəqəsi: koordinatda tüstü, helikopter və briqadalar çıxsın!',
  },
  {
    id: 'act6_heli_approach',
    startSec: 157.6,
    endSec: 161.4,
    durationSec: 3.8,
    speaker: 'dispatcher',
    textAz:
      'Hava briqadası · 112: Helikopter hərəkətə keçdi, yanğın zonasına yaxınlaşır.',
  },
  {
    id: 'act6_response',
    startSec: 162.0,
    endSec: 170.76,
    durationSec: 8.76,
    speaker: 'narrator',
    textAz:
      'Yanğınsöndürənlər və xilasetmə helikopteri əraziyə çatır. Havadan su atışı və yerdən müdaxilə ilə alovun qarşısı kəsilir.',
  },
  {
    id: 'act7_aftermath',
    startSec: 177.5,
    endSec: 185.47,
    durationSec: 7.97,
    speaker: 'narrator',
    textAz:
      'Yanğın nəzarət altına alınır. Lakin qaralmış torpaq bir anlıq etinasızlığın ağır izini daşıyır.',
  },
] as const;

export function getActiveNarrationCue(tSec: number): NarrationCue | null {
  for (const cue of NARRATION_CUES) {
    if (tSec >= cue.startSec && tSec <= cue.endSec) {
      return cue;
    }
  }
  return null;
}

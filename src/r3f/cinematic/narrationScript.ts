// ============================================================
// Documentary Narration Script & Cue Timeline
// Civil Defense: THE LAST EMBER (200.0s / 8 Acts)
// Exact durations measured directly from generated MP3 frames.
// ============================================================

export type NarrationSpeaker = 'narrator' | 'dispatcher';

export interface NarrationCue {
  id: string;
  startSec: number;
  endSec: number;
  audioUrl: string;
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
    audioUrl: '/audio/narration/act1_opening.mp3',
    speaker: 'narrator',
    textAz:
      'Səhər sükutu içində nəfəs alan bu yaşıl meşə — illərin əmanətidir. Hər şeyin taleyi isə bircə anlıq məsuliyyətdən asılıdır.',
  },
  {
    id: 'act2_family',
    startSec: 27.0,
    endSec: 35.21,
    durationSec: 8.21,
    audioUrl: '/audio/narration/act2_family.mp3',
    speaker: 'narrator',
    textAz:
      'Şəhərdən uzaqlaşan ailə meşə talasında istirahət üçün dayanır. Ocaq qalanır, sakit bir gün başlayır.',
  },
  {
    id: 'act3_cleanup',
    startSec: 62.0,
    endSec: 70.42,
    durationSec: 8.42,
    audioUrl: '/audio/narration/act3_cleanup.mp3',
    speaker: 'narrator',
    textAz:
      'Gün sona çatır. Ailə əşyalarını toplayıb yola düşür — lakin ocaqdakı közlər tam söndürülmədən tərk edilir.',
  },
  {
    id: 'act3_embers',
    startSec: 81.5,
    endSec: 88.77,
    durationSec: 7.27,
    audioUrl: '/audio/narration/act3_embers.mp3',
    speaker: 'narrator',
    textAz:
      'Avtomobil uzaqlaşır. Sönmüş görünən közlərin altında isə hələ də gizli istilik qalır.',
  },
  {
    id: 'act4_spark',
    startSec: 94.5,
    endSec: 101.56,
    durationSec: 7.06,
    audioUrl: '/audio/narration/act4_spark.mp3',
    speaker: 'narrator',
    textAz:
      'Külək güclənir. Bir köz quru otların üzərinə düşür — tüstü qalxır və ilk alov doğulur.',
  },
  {
    id: 'act5_wildfire',
    startSec: 115.5,
    endSec: 123.52,
    durationSec: 8.02,
    audioUrl: '/audio/narration/act5_wildfire.mp3',
    speaker: 'narrator',
    textAz:
      'Alov bir neçə dəqiqə ərzində quru yamacla yuxarı yayılır. Tüstü sütunu göyə ucalır, meşə təhlükə altındadır.',
  },
  {
    id: 'act6_station_dispatch',
    startSec: 151.9,
    endSec: 157.47,
    durationSec: 5.57,
    audioUrl: '/audio/narration/act6_station_dispatch.mp3',
    speaker: 'dispatcher',
    textAz:
      '112, Dağ məntəqəsi: koordinatda tüstü, helikopter və briqadalar çıxsın!',
  },
  {
    id: 'act6_response',
    startSec: 162.0,
    endSec: 170.76,
    durationSec: 8.76,
    audioUrl: '/audio/narration/act6_response.mp3',
    speaker: 'narrator',
    textAz:
      'Yanğınsöndürənlər və xilasetmə helikopteri əraziyə çatır. Havadan su atışı və yerdən müdaxilə ilə alovun qarşısı kəsilir.',
  },
  {
    id: 'act7_aftermath',
    startSec: 177.5,
    endSec: 185.47,
    durationSec: 7.97,
    audioUrl: '/audio/narration/act7_aftermath.mp3',
    speaker: 'narrator',
    textAz:
      'Yanğın nəzarət altına alınır. Lakin qaralmış torpaq bir anlıq etinasızlığın ağır izini daşıyır.',
  },
  {
    id: 'act8_closing',
    startSec: 190.5,
    endSec: 197.65,
    durationSec: 7.15,
    audioUrl: '/audio/narration/act8_closing.mp3',
    speaker: 'narrator',
    textAz:
      'Bir kiçik qığılcım bütöv bir meşəni məhv edə bilər. Təbiəti qoruyun — həyatı qoruyun.',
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

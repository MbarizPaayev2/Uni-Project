// ============================================================
// Documentary Caption Script & Cue Timeline
// Civil Defense: THE LAST EMBER (8 Acts, film seconds)
// Synchronized with visual action across Acts 1–7.
// ============================================================

import { CONVOY_CUT, PLANE_CUT, RELIEF_CUT, storyToFilm } from './filmClock';

export type NarrationSpeaker = 'narrator' | 'dispatcher';

export interface NarrationCue {
  id: string;
  startSec: number;
  endSec: number;
  speaker: NarrationSpeaker;
  textAz: string;
  durationSec: number;
}

/** A cue given in story seconds. */
const at = (
  story: number,
  durationSec: number,
  cue: Pick<NarrationCue, 'id' | 'speaker' | 'textAz'>
): NarrationCue => {
  const startSec = storyToFilm(story);
  return { ...cue, startSec, endSec: startSec + durationSec, durationSec };
};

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
    id: 'act5_front',
    startSec: 132.2,
    endSec: 140.4,
    durationSec: 8.2,
    speaker: 'narrator',
    textAz:
      'Artıq yamacın hamısı bir yanğın cəbhəsidir. Külək qığılcımları irəli aparır və yeni alov ocaqları yaradır.',
  },
  {
    id: 'act6_scouts',
    startSec: CONVOY_CUT + 0.5,
    endSec: CONVOY_CUT + 8.6,
    durationSec: 8.1,
    speaker: 'narrator',
    textAz:
      'Tüstünü görən meşə qoruyucusu və kəşfiyyat qrupu UAZ avtomobillərində yanğın yerinə tələsir.',
  },
  at(151.9, 5.57, {
    id: 'act6_station_dispatch',
    speaker: 'dispatcher',
    textAz:
      '112, Dağ məntəqəsi: koordinatda tüstü, helikopter və briqadalar çıxsın!',
  }),
  at(157.6, 3.5, {
    id: 'act6_heli_approach',
    speaker: 'dispatcher',
    textAz:
      'Hava briqadası · 112: Şəlalənin başından su götürürük, yanğın zonasına uçuruq.',
  }),
  at(161.2, 6.1, {
    id: 'act6_response',
    speaker: 'narrator',
    textAz:
      'Xilasetmə helikopteri suyu birbaşa alovun üstünə tökür, yanğınsöndürənlər isə yerdən irəliləyir.',
  }),
  {
    id: 'act6_tanker',
    startSec: PLANE_CUT + 1,
    endSec: PLANE_CUT + 5.2,
    durationSec: 4.2,
    speaker: 'narrator',
    textAz:
      'Köməyə su daşıyan sarı təyyarə də gəlir.',
  },
  at(176.0, 3.6, {
    id: 'act7_out',
    speaker: 'narrator',
    textAz: 'Son alovlar söndürülür. Amma iş hələ bitməyib.',
  }),
  {
    id: 'act7_relief',
    startSec: RELIEF_CUT + 0.3,
    endSec: RELIEF_CUT + 5.3,
    durationSec: 5.0,
    speaker: 'narrator',
    textAz:
      'Azərbaycan Qızıl Aypara Cəmiyyəti su, ərzaq və ilk tibbi yardım gətirir.',
  },
  {
    id: 'act7_water_service',
    startSec: RELIEF_CUT + 5.8,
    endSec: RELIEF_CUT + 10.3,
    durationSec: 4.5,
    speaker: 'narrator',
    textAz:
      'Yanmış meşəyə Suların İstifadəsinə və Mühafizəsinə Dövlət Nəzarəti Xidməti də gəlir.',
  },
  {
    id: 'act7_water_sample',
    startSec: RELIEF_CUT + 10.8,
    endSec: RELIEF_CUT + 20.0,
    durationSec: 9.2,
    speaker: 'narrator',
    textAz:
      'Yağış külü çaya yuya bilər. Mütəxəssislər su nümunəsi götürüb yoxlayır, çünki meşə də, insan da bu suyla yaşayır.',
  },
  {
    id: 'act7_renewal',
    startSec: RELIEF_CUT + 21.2,
    endSec: RELIEF_CUT + 28.0,
    durationSec: 6.8,
    speaker: 'narrator',
    textAz: 'Su təmiz qalanda torpaq yenidən oyanır. Külün içindən ilk yaşıl cücərtilər qalxır.',
  },
  at(182.2, 7.6, {
    id: 'act7_aftermath',
    speaker: 'narrator',
    textAz:
      'Yanğın bir qığılcımdan başlayır, meşənin bərpası isə onilliklər çəkir. Onu qorumaq hamımızın əlindədir.',
  }),
] as const;

export function getActiveNarrationCue(tSec: number): NarrationCue | null {
  for (const cue of NARRATION_CUES) {
    if (tSec >= cue.startSec && tSec <= cue.endSec) {
      return cue;
    }
  }
  return null;
}

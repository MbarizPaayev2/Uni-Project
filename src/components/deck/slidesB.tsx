'use client';

// Slides 12-20: who stops the fire, what people do, what comes after.

import React from 'react';
import { A, Clip, Hot, Lead, P, Photo, Title, type Slide } from './deckKit';

const CC = 'Wikimedia Commons';

export const SLIDES_B: Slide[] = [
  {
    id: 'detection',
    tone: 'water',
    source: 'NASA FIRMS; NOAA',
    photo: `Videolar: NASA SVS. Foto: U.S. National Archives / ${CC}`,
    el: (
      <div className="absolute inset-0 grid grid-cols-[1fr_430px]">
        <div className="flex flex-col pl-[80px] pr-[50px] pt-[60px]">
          <Title>Yanğını ilk dəqiqələrdə görmək lazımdır</Title>
          <div className="mt-8 grid grid-cols-2 gap-[6px]">
            <div className="h-[370px]">
              <Clip name="v_sat" alt="Yer ətrafında peyk" />
            </div>
            <div className="h-[370px]">
              <Clip name="v_scan" alt="Peyk sahəni xana-xana yoxlayır" />
            </div>
          </div>
          <div className="mt-8 grid grid-cols-3 gap-10">
            {[
              ['Peyk', 'Yerin istiliyini ölçür. VIIRS cihazı 375 metrlik xanada isti nöqtəni seçir.'],
              ['Dron və kamera', 'İstilik kamerası tüstünün içindən alov xəttini göstərir.'],
              ['İnsan', 'İlk xəbər çox vaxt telefonla gəlir. Yeri dəqiq de: yol, kənd, çay.'],
            ].map(([t, d]) => (
              <div key={t}>
                <div className="text-[32px] font-bold text-[color:var(--accent)]">{t}</div>
                <p className="mt-2 text-[23px] leading-[1.45] text-[color:var(--soft)]">{d}</p>
              </div>
            ))}
          </div>
        </div>
        <Photo src={`${P}tower.jpg`} alt="Meşədə yanğın müşahidə qülləsi" pos="52% center" />
      </div>
    ),
  },

  {
    id: 'chain',
    tone: 'night',
    source: 'Mülki müdafiə mühazirələri, Mövzu 1–2',
    photo: `Foto: U.S. Forest Service / ${CC}`,
    el: (
      <div className="absolute inset-0 grid grid-cols-[1fr_500px]">
        <div className="flex flex-col pl-[80px] pr-[60px] pt-[60px] pb-[72px]">
          <Title>Azərbaycanda kim əmr verir?</Title>
          <ol className="mt-8 flex flex-1 flex-col justify-between">
            {(
              [
                ['Prezident', 'ali ümumi rəhbərlik', 100, '#24583a'],
                ['Baş Nazir', 'mülki müdafiənin rəhbəri', 91, '#1f4d33'],
                ['Fövqəladə Hallar Nazirliyi', 'mərkəzi icra orqanı', 82, '#1b432c'],
                ['Şəhər və rayon icra hakimiyyətləri', 'ərazi və obyekt rəhbərləri', 73, '#173925'],
                ['Rayon qərargahı', '12–16 nəfər, 6 ixtisaslaşmış dəstə', 64, '#13301f'],
              ] as const
            ).map(([n, r, w, c]) => (
              <li key={n} className="flex h-[96px] flex-col justify-center pl-8 pr-6" style={{ width: `${w}%`, background: c }}>
                <div className="text-[29px] font-bold leading-tight">{n}</div>
                <div className="text-[22px] text-[color:var(--soft)]">{r}</div>
              </li>
            ))}
          </ol>
          <dl className="mt-8 grid grid-cols-3 gap-8 text-[21px] leading-[1.35] text-[color:var(--soft)]">
            {[
              ['1992', 'Mülki müdafiə əsasnaməsi (73 №-li Fərman)'],
              ['1993', 'Beynəlxalq Mülki Müdafiə Təşkilatına üzvlük'],
              ['1998', '"Mülki müdafiə haqqında" Qanunun tətbiqi'],
            ].map(([y, t]) => (
              <div key={y}>
                <dt className="text-[28px] font-bold text-[color:var(--accent)]">{y}</dt>
                <dd>{t}</dd>
              </div>
            ))}
          </dl>
        </div>
        <Photo src={`${P}silhouette.jpg`} alt="Alov qarşısında üç yanğınsöndürən" pos="35% center" />
      </div>
    ),
  },

  {
    id: 'response',
    tone: 'coal',
    source: 'Mülki müdafiə mühazirələri. Müddətlər tədris nümunəsidir',
    photo: 'Video: Kaliforniya ştatı, 2020',
    el: (
      <div className="absolute inset-0 flex flex-col">
        <div className="grid h-[460px] shrink-0 grid-cols-[1fr_760px] grid-rows-1">
          <div className="flex flex-col justify-center pl-[80px] pr-[50px]">
            <Title>112-yə zəngdən sonra nə baş verir?</Title>
            <Lead className="mt-5">Səkkiz addım, bir komanda mərkəzi.</Lead>
          </div>
          <Clip name="v_crew" alt="Yanğınsöndürən közərən ağacı su ilə söndürür" pos="center 60%" />
        </div>
        <div className="grid flex-1 grid-cols-4 content-start gap-x-9 gap-y-7 px-[80px] pt-[40px]">
          {[
            ['0–5 dəq', 'Aşkarlama', 'Qüllə, peyk və ya zəng'],
            ['5–15 dəq', 'Qiymətləndirmə', 'Ölçü, külək, kəndə məsafə'],
            ['10–25 dəq', 'Komanda mərkəzi', 'FHN texnikanı göndərir'],
            ['20–40 dəq', 'Sahə rəhbəri', 'Ərazini sektorlara bölür'],
            ['Aktiv faza', 'Müdaxilə', 'Söndürmə, tibb, polis birgə'],
            ['Eyni vaxtda', 'Evakuasiya', 'Əhali təhlükəsiz yolla çıxır'],
            ['Davamlı', 'Resurslar', 'Su, növbə və hava dəstəyi'],
            ['Sonda', 'Tam söndürmə', 'Hər köz yoxlanır, sonra qayıdış'],
          ].map(([w, t, d], i) => (
            <div key={t} className="border-t-[3px] border-[color:var(--accent)] pt-3">
              <div className="flex items-baseline justify-between text-[22px] text-[color:var(--accent)]">
                <span className="font-bold">{i + 1}</span>
                <span>{w}</span>
              </div>
              <div className="mt-1 text-[30px] font-bold leading-tight">{t}</div>
              <div className="mt-1 text-[22px] leading-[1.35] text-[color:var(--soft)]">{d}</div>
            </div>
          ))}
        </div>
      </div>
    ),
  },

  {
    id: 'machines',
    tone: 'sand',
    source: 'Be-200 texniki məlumatı (Wikipedia); Report.az, avqust 2024',
    photo: 'Fotolar: Sergey Vladimirov (CC BY 2.0), U.S. Air Force. Video: U.S. Forest Service, 2026',
    el: (
      <div className="absolute inset-0 grid grid-cols-[1fr_400px]">
        <div className="flex flex-col">
          <div className="grid h-[520px] shrink-0 grid-cols-2 grid-rows-1 gap-[6px] pr-[6px]">
            <Photo src={`${P}be200.jpg`} alt="Be-200 təyyarəsi aviaşouda rəngli su buraxır" />
            <Clip name="v_drop" alt="Təyyarə meşənin qarşısına qırmızı maddə səpir" />
          </div>
          <div className="pl-[80px] pr-[50px] pt-[38px]">
            <Title>Göydən su, yerdən zolaq</Title>
            <div className="mt-6 grid grid-cols-2 gap-12">
              <div>
                <div className="text-[30px] font-bold leading-tight">
                  <Hot>Be-200</Hot> 14 saniyədə 12 ton su götürür
                </div>
                <p className="mt-2 text-[22px] leading-[1.45] text-[color:var(--soft)]">
                  Göldə dayanmadan dolur. FHN-nin Be-200ÇS təyyarəsi 2024-cü ilin avqustunda Türkiyədə yanğın söndürüb.
                </p>
              </div>
              <div>
                <div className="text-[30px] font-bold leading-tight">
                  <Hot>Qırmızı maddə</Hot> alovun qabağına səpilir
                </div>
                <p className="mt-2 text-[22px] leading-[1.45] text-[color:var(--soft)]">
                  Retardant otu və ağacı örtür, onlar çətin yanır. Alov həmin zolağa çatanda zəifləyir.
                </p>
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col">
          <div className="h-[590px] shrink-0">
            <Photo src={`${P}bucket.jpg`} alt="Helikopter asma vedrədən su boşaldır" pos="center 25%" />
          </div>
          <div className="px-8 pt-7">
            <div className="text-[30px] font-bold leading-tight">
              <Hot>Helikopter</Hot> dar dərəyə girir
            </div>
            <p className="mt-2 text-[22px] leading-[1.45] text-[color:var(--soft)]">
              Asma vedrə kiçik göldən dolur. Yerdə briqada quru otu təmizləyib zolaq açır.
            </p>
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'people',
    tone: 'night',
    source: 'Mülki müdafiə mühazirələri; FEMA; WHO',
    photo: 'Foto: Northern Arizona Incident Management Team, CC BY-SA 2.0',
    el: (
      <div className="absolute inset-0 flex flex-col">
        <div className="grid h-[480px] shrink-0 grid-cols-[1fr_800px] grid-rows-1">
          <div className="flex flex-col justify-center pl-[80px] pr-[40px]">
            <div className="text-[190px] font-bold leading-[0.9] tracking-tight text-[color:var(--accent)]">112</div>
            <p className="mt-6 text-[30px] font-semibold leading-[1.35]">
              Uzaqlaş. Zəng et. Yeri dəqiq de.
              <br />
              Rəsmi göstərişə əməl et.
            </p>
          </div>
          <Photo src={`${P}taylor.jpg`} alt="Yanğınsöndürənlər alovun yanında işləyir" pos="center 55%" />
        </div>
        <div className="grid flex-1 grid-cols-2 gap-16 px-[80px] pt-[40px]">
          <div>
            <div className="border-b-[3px] border-[#52b788] pb-3 text-[34px] font-bold text-[#7fdcab]">Belə et</div>
            <ul className="mt-5 space-y-3 text-[25px] leading-[1.35]">
              <li>Alovun yolundan yana çıx, yamacda aşağı en.</li>
              <li>Tüstüdə əyil, ağzını N95 maska ilə ört.</li>
              <li>Evdən çıxanda qazı bağla, pəncərələri ört.</li>
              <li>Ailə ilə iki çıxış yolu və görüş yeri seç.</li>
            </ul>
          </div>
          <div>
            <div className="border-b-[3px] border-[#ff6b4a] pb-3 text-[34px] font-bold text-[#ff8a6b]">Belə etmə</div>
            <ul className="mt-5 space-y-3 text-[25px] leading-[1.35]">
              <li>Video çəkmək üçün alova yaxınlaşma.</li>
              <li>Yoxuş yuxarı qaçma, alov səndən sürətlidir.</li>
              <li>Evakuasiyanı gecikdirmə, əşya üçün qayıtma.</li>
              <li>Sıx tüstünün içinə maşınla girmə.</li>
            </ul>
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'bag',
    tone: 'sand',
    source: 'FEMA / Ready.gov; mülki müdafiə mühazirələri',
    photo: `Foto: ${CC}`,
    el: (
      <div className="absolute inset-0 grid grid-cols-[800px_1fr]">
        <div className="flex items-center justify-center pl-[30px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${P}kit.jpg`} alt="Təcili yardım çantası, su, fənər, əlcək və eynək" className="w-full mix-blend-multiply brightness-105" />
        </div>
        <div className="flex flex-col pl-[64px] pr-[80px] pt-[64px] pb-[76px]">
          <Title>Bir çanta, on dəqiqə</Title>
          <Lead className="mt-5">
            Yanğın mövsümündən əvvəl yığ, qapının yanında saxla. Göstəriş gələndə axtarmağa vaxt olmur.
          </Lead>
          <dl className="mt-auto">
            {[
              ['Sənədlər', 'su keçirməyən paketdə, surəti telefonda'],
              ['Su və qida', 'üç günlük, hər nəfərə gündə təxminən 4 litr su'],
              ['Dərman', 'gündəlik dərmanlar və ilk yardım dəsti'],
              ['N95 maska', 'adi parça tüstünün xırda hissəciyini tutmur'],
              ['İşıq, enerji', 'fənər, batareya, powerbank'],
              ['Pul, xəritə', 'işıq və internet olmaya bilər'],
            ].map(([t, d]) => (
              <div
                key={t}
                className="grid grid-cols-[190px_1fr] items-baseline border-t border-[color:var(--line)] py-[15px]"
              >
                <dt className="text-[26px] font-bold">{t}</dt>
                <dd className="text-[23px] leading-[1.35] text-[color:var(--soft)]">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    ),
  },

  {
    id: 'water',
    tone: 'water',
    source: 'sdnx.gov.az; USGS "Water Quality After Wildfire"; US EPA',
    photo: 'Fotolar: sdnx.gov.az',
    el: (
      <div className="absolute inset-0 grid grid-cols-[680px_1fr]">
        <div className="grid min-h-0 grid-rows-[1.3fr_1fr] gap-[6px]">
          <div className="min-h-0">
            <Photo src={`${A}stream.jpg`} alt="ADSEA əməkdaşı çaydan su nümunəsi götürür" pos="40% center" />
          </div>
          <div className="min-h-0">
            <Photo src={`${A}service.jpg`} alt="Xidmətin avtomobili və iki əməkdaş" pos="center" />
          </div>
        </div>
        <div className="flex flex-col pl-[60px] pr-[80px] pt-[56px] pb-[72px]">
          <Title size={56}>Yanğın sönür, növbə suyundur</Title>
          <div className="mt-8 grid grid-cols-3 gap-7">
            {[
              ['Kül', 'yamacda qalır, torpaq çılpaqdır'],
              ['Yağış', 'külü, lili və metalları yuyur'],
              ['Çay', 'bulanır, içməli su risk altına düşür'],
            ].map(([t, d]) => (
              <div key={t} className="border-t-[3px] border-[color:var(--accent)] pt-3">
                <div className="text-[32px] font-bold">{t}</div>
                <div className="mt-1 text-[22px] leading-[1.4] text-[color:var(--soft)]">{d}</div>
              </div>
            ))}
          </div>
          <div className="mt-auto">
            <div className="text-[33px] font-bold leading-[1.2] text-[color:var(--accent)]">
              Suların İstifadəsinə və Mühafizəsinə Dövlət Nəzarəti Xidməti
            </div>
            <p className="mt-4 text-[23px] leading-[1.5] text-[color:var(--soft)]">
              Yanğını FHN söndürür. Çayların və göllərin vəziyyətinə isə Azərbaycan Dövlət Su Ehtiyatları Agentliyi yanında olan
              bu xidmət nəzarət edir. Yanan meşənin çayı da onun nəzarət sahəsinə düşür.
            </p>
            <ul className="mt-5 space-y-2 text-[24px] leading-[1.4]">
              <li>Su obyektlərinin monitorinqini aparır.</li>
              <li>Su mühafizə zonalarında qaydalara nəzarət edir.</li>
              <li>Ekoloji və sanitar tələblərə əməl olunmasını yoxlayır.</li>
            </ul>
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'project',
    tone: 'night',
    photo: 'Kadrlar: layihənin öz 3D filmi',
    el: (
      <div className="absolute inset-0 flex flex-col">
        <div className="grid h-[620px] shrink-0 grid-cols-[1.62fr_1fr] grid-rows-1 gap-[6px]">
          <Photo src={`${P}film_fire.jpg`} alt="3D filmdən kadr: çayın o tayında yanan meşə" />
          <div className="grid min-h-0 grid-rows-2 gap-[6px]">
            <div className="min-h-0">
              <Photo src={`${P}film_service.jpg`} alt="3D filmdən kadr: su xidmətinin maşını yanmış meşədə" />
            </div>
            <div className="min-h-0">
              <Photo src={`${P}film_river.jpg`} alt="3D filmdən kadr: su nümunəsi götürən mütəxəssislər" />
            </div>
          </div>
        </div>
        <div className="grid flex-1 grid-cols-[460px_1fr] gap-12 px-[80px] pt-[40px]">
          <Title size={50}>Layihəmiz: brauzerdə 3D meşə</Title>
          <div className="grid grid-cols-3 gap-9">
            {[
              ['Film', 'Bir qığılcımdan ilk cücərtiyə qədər, musiqi və səslə 4 dəqiqə'],
              ['Simulyasiya', 'Küləyi, nəmliyi və yoxuşu dəyiş, yanğının necə getdiyini gör'],
              ['Ssenari və test', '4 əməliyyat ssenarisi və 10 suallıq bilik yoxlaması'],
            ].map(([t, d]) => (
              <div key={t}>
                <div className="text-[31px] font-bold text-[color:var(--accent)]">{t}</div>
                <p className="mt-2 text-[22px] leading-[1.45] text-[color:var(--soft)]">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'end',
    tone: 'moss',
    source: 'FAO, UNEP, EC JRC, CSIRO, USGS, EPA, NASA, ETSN, AZƏRTAC, sdnx.gov.az, mülki müdafiə mühazirələri',
    photo: 'Video: NASA SVS',
    el: (
      <div className="absolute inset-0 grid grid-cols-[1fr_780px]">
        <div className="flex flex-col justify-between pl-[80px] pr-[56px] pt-[72px] pb-[96px]">
          <Title size={64}>
            Meşə bir günə yanır, <Hot>onilliklərlə</Hot> qayıdır
          </Title>
          <ul className="text-[27px] leading-[1.4]">
            {[
              ['Qoru', 'ocağı su ilə söndür, quru ot yandırma.'],
              ['Xəbər ver', 'tüstü görsən, dərhal 112-yə zəng et.'],
              ['Bərpa et', 'suyu, torpağı və cavan ağacı qoru.'],
            ].map(([t, d]) => (
              <li key={t} className="border-t border-[color:var(--line)] py-5">
                <b className="text-[color:var(--accent)]">{t}:</b> {d}
              </li>
            ))}
          </ul>
          <div>
            <div className="text-[40px] font-bold leading-tight">Diqqətiniz üçün təşəkkür edirik!</div>
            <div className="mt-2 text-[24px] text-[color:var(--soft)]">Xıdırov İdris, Paşayev Mübariz</div>
          </div>
        </div>
        <Clip name="v_sprout" alt="İynəyarpaqların arasından çıxan yaşıl cücərti" />
      </div>
    ),
  },
];

'use client';

// Slides 14-25: how fast it goes, who stops it, what people do, what comes after.

import React from 'react';
import { A, Big, Clip, DISPLAY, Hot, Ink, P, Photo, Shade, Text, Title, type Slide } from './deckKit';

// One mountain whose side gets steeper: flat, 10, 20, 30 degrees.
const HILL = (() => {
  let y = 800;
  return [0, 10, 20, 30].map((deg, i) => {
    const x = i * 400;
    const y2 = y - Math.tan((deg * Math.PI) / 180) * 400;
    const part = { deg, x, y1: y, x2: x + 400, y2, k: 2 ** i };
    y = y2;
    return part;
  });
})();

export const SLIDES_B: Slide[] = [
  {
    id: 'speed',
    tone: 'coal',
    el: (
      <div className="absolute inset-0">
        <Clip name="h_smoke" alt="Küləyin meşə üzərində apardığı tüstü" pos="center" filter="saturate(1.25) contrast(1.1)" />
        <Shade css="linear-gradient(90deg, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.5) 45%, rgba(0,0,0,0.1) 75%)" />
        <svg viewBox="0 0 1600 900" className="absolute inset-0 h-full w-full" role="img" aria-label="Yoxuş artdıqca yanğının sürəti: bir, iki, dörd, səkkiz dəfə">
          <defs>
            <filter id="hot" x="-10%" y="-60%" width="120%" height="220%">
              <feGaussianBlur stdDeviation="14" />
            </filter>
          </defs>
          <path d={`M0 900 V800 ${HILL.map((p) => `L${p.x2} ${p.y2}`).join(' ')} V900 Z`} fill="#070504" />
          <path d={`M0 800 ${HILL.map((p) => `L${p.x2} ${p.y2}`).join(' ')}`} stroke="#ff5a10" strokeWidth={26} fill="none" filter="url(#hot)" />
          <path d={`M0 800 ${HILL.map((p) => `L${p.x2} ${p.y2}`).join(' ')}`} stroke="#ffb54a" strokeWidth={7} fill="none" />
          {HILL.map((p) => (
            <g key={p.deg} transform={`translate(${p.x + 200} ${(p.y1 + p.y2) / 2})`}>
              <text className={DISPLAY} textAnchor="middle" y={-30} fill="#fff" fontSize={70 + p.k * 14} style={{ filter: 'drop-shadow(0 3px 10px rgba(0,0,0,0.85))' }}>
                ×{p.k}
              </text>
              <text textAnchor="middle" y={66} fill="#d6d6cf" fontSize={28} fontWeight={600}>
                {p.deg === 0 ? 'düz yer' : `${p.deg}° yoxuş`}
              </text>
            </g>
          ))}
        </svg>
        <div className="absolute left-[70px] top-[52px]">
          <Title size={92}>Yanğın yoxuşu sevir</Title>
          <div className="mt-5 flex items-end gap-6">
            <Big size={270}>8,2</Big>
            <Title size={76} className="pb-3">km/saat</Title>
          </div>
          <Text size={29} className="mt-12 w-[690px]">
            Cənubi Koreya, mart 2025: ölkənin rekordu. Sürətli piyada saatda 5 km gedir. <Ink>Ondan piyada qaçmaq olmur.</Ink>
          </Text>
        </div>
        <Text size={29} className="absolute bottom-[40px] right-[60px] w-[560px] text-right">
          Hər 10 dərəcə sürəti iki dəfə artırır. <Ink>Yuxarı qaçma, aşağı və yana çıx.</Ink>
        </Text>
      </div>
    ),
  },

  {
    id: 'embers',
    tone: 'coal',
    el: (
      <div className="absolute inset-0">
        <Clip name="h_embers" alt="Gecə yamacda közərən minlərlə köz" pos="center" filter="brightness(1.25) saturate(1.2)" />
        <Shade css="linear-gradient(0deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.7) 28%, rgba(0,0,0,0.1) 52%, rgba(0,0,0,0.35) 100%)" />
        <svg viewBox="0 0 1600 900" className="absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <linearGradient id="arc" x1="0" x2="1">
              <stop offset="0" stopColor="#ff5a10" stopOpacity="0" />
              <stop offset="0.5" stopColor="#ff8a34" />
              <stop offset="1" stopColor="#fff0c0" />
            </linearGradient>
          </defs>
          <path d="M250 500 C500 -20 1230 -60 1500 500" stroke="url(#arc)" strokeWidth={7} strokeDasharray="3 19" strokeLinecap="round" fill="none" />
          <circle cx={1500} cy={500} r={34} fill="#ff8a34" opacity={0.35} />
          <circle cx={1500} cy={500} r={14} fill="#fff0c0" />
        </svg>
        <Title size={104} className="absolute left-[70px] top-[52px]">
          Köz <Hot>uçur</Hot>
        </Title>
        <Big size={380} color="#fff" className="absolute left-[430px] top-[200px] [text-shadow:0_8px_60px_rgba(0,0,0,0.8)]">
          33 km
        </Big>
        <div className="absolute inset-x-[70px] bottom-[54px] grid grid-cols-[1.15fr_1fr_1fr] gap-14">
          {[
            ['Bakıdan Sumqayıta', 'Avstraliya, 2009: külək közü bu qədər uzağa aparıb və orada yeni yanğın başlayıb.'],
            ['90%-ə qədər', 'Yanan evlərin çoxunu alov divarı yox, dama və həyətə düşən köz alışdırır.'],
            ['1,5 metr', 'Evin ətrafında ot və odun olmayan zolaq saxla. Risk yarıya enir.'],
          ].map(([v, d]) => (
            <div key={v}>
              <Title size={64}>
                <Hot>{v}</Hot>
              </Title>
              <Text size={27} className="mt-2">
                {d}
              </Text>
            </div>
          ))}
        </div>
      </div>
    ),
  },

  {
    id: 'weather',
    tone: 'sky',
    el: (
      <div className="absolute inset-0">
        <Clip name="h_plume" alt="Üfüqdə göyə qalxan nəhəng tüstü sütunu" pos="center" filter="contrast(1.12) saturate(1.1)" />
        <Shade css="linear-gradient(90deg, rgba(3,14,22,0.86) 0%, rgba(3,14,22,0.5) 36%, rgba(3,14,22,0) 56%), linear-gradient(270deg, rgba(3,14,22,0.75) 0%, rgba(3,14,22,0) 26%)" />
        <div className="absolute left-[70px] top-[56px] w-[760px]">
          <Title size={124}>
            Yanğın öz
            <br />
            <Hot>havasını yaradır</Hot>
          </Title>
        </div>
        <ul className="absolute bottom-[56px] left-[70px] w-[610px]">
          {[
            ['Külək', 'İsti hava qalxır, ətrafdan təzə hava sorulur. Alov özünü üfürür.'],
            ['Bulud', 'Tüstü yuxarıda soyuyur və tufan buluduna çevrilir.'],
            ['İldırım', 'Bu bulud qabaqda yeni yanğınlar yandıra bilir.'],
          ].map(([t, d]) => (
            <li key={t} className="pt-5">
              <Title size={68}>{t}</Title>
              <Text size={28} className="mt-1">
                {d}
              </Text>
            </li>
          ))}
        </ul>
        {/* altitude scale: 50 px per km */}
        <div className="absolute bottom-[60px] right-[60px] h-[750px] w-[440px]">
          <div className="absolute inset-y-0 right-0 w-[6px] bg-gradient-to-t from-[#ff8a34] to-white" />
          {(
            [
              [15, '15 km', 'tüstü buraya çatır', '#fff', 110],
              [8.85, '8,8 km', 'Everest', '#ffd9a8', 76],
              [0, '0', 'yanan meşə', '#ff9a3d', 60],
            ] as const
          ).map(([km, v, t, c, s]) => (
            <div key={v} className="absolute right-0 flex items-center gap-5" style={{ bottom: km === 0 ? 0 : km * 50 - (km === 15 ? s : s / 2) }}>
              <div className="text-right [text-shadow:0_2px_14px_rgba(0,0,0,0.9)]">
                <Big size={s} color={c}>{v}</Big>
                <div className="mt-1 text-[27px] font-semibold">{t}</div>
              </div>
              <div className="h-[6px] w-[54px]" style={{ background: c }} />
            </div>
          ))}
        </div>
      </div>
    ),
  },

  {
    id: 'seyitgazi',
    tone: 'coal',
    el: (
      <div className="absolute inset-0">
        <Clip name="h_front" alt="Meşədə küləyin yatırdığı alov və tüstü" pos="center" filter="brightness(1.45) contrast(1.15) saturate(1.4)" />
        <Shade css="linear-gradient(0deg, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.88) 33%, rgba(0,0,0,0.1) 58%, rgba(0,0,0,0.35) 100%), linear-gradient(90deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.3) 100%)" />
        <div className="absolute left-[70px] top-[52px]">
          <Text size={29}>
            <Ink>Türkiyə, Əskişəhər, 23 iyul 2025</Ink>
          </Text>
          <Title size={190} className="mt-3">
            Külək döndü
          </Title>
        </div>
        <div className="absolute left-[70px] top-[330px] flex items-end gap-[90px]">
          <div className="flex items-end gap-7">
            <Big size={230} color="#fff">24</Big>
            <Text size={30} className="w-[230px] pb-2">
              nəfər alovun ortasında qaldı
            </Text>
          </div>
          <div className="flex items-end gap-7">
            <Big size={230}>10</Big>
            <Text size={30} className="w-[480px] pb-2">
              nəfər həlak oldu: 5 meşə işçisi, 5 AKUT könüllüsü. <Ink>Onlar kömək etməyə gəlmişdilər.</Ink>
            </Text>
          </div>
        </div>
        <div className="absolute inset-x-[70px] bottom-[56px]">
          <Title size={58}>Buna görə işə beş şərtlə başlayırlar</Title>
          <div className="mt-5 grid grid-cols-[1fr_1fr_1fr_1.1fr_1.1fr] gap-9">
            {[
              ['Gözətçi', 'alova və küləyə baxır'],
              ['Rabitə', 'hamı bir-birini eşidir'],
              ['Çıxış yolu', 'ən azı iki dənə'],
              ['Sığınacaq', 'alovdan 4 alov boyu uzaq'],
              ['Dayaq', 'yol və ya artıq yanmış yer'],
            ].map(([t, d]) => (
              <div key={t}>
                <Title size={54}>
                  <Hot>{t}</Hot>
                </Title>
                <Text size={26} className="mt-1">
                  {d}
                </Text>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'satellites',
    tone: 'coal',
    el: (
      <div className="absolute inset-0">
        <div className="absolute inset-y-0 left-[-330px] w-[1600px]">
          <Clip name="h_sat" alt="Yer ətrafında peyk" />
        </div>
        <Shade css="linear-gradient(90deg, rgba(0,0,0,0) 34%, rgba(0,0,0,0.8) 56%, #000 78%)" />
        <div className="absolute left-[800px] right-[60px] top-[56px]">
          <Title size={112}>
            Göydəki göz
            <br />
            <Hot>75 dəfə itiləşdi</Hot>
          </Title>
          <div className="mt-9 flex gap-9">
            <svg viewBox="0 0 300 300" className="h-[300px] w-[300px] shrink-0" role="img" aria-label="375 metrlik və 5 metrlik xana eyni miqyasda">
              <rect x={2} y={2} width={296} height={296} fill="rgba(90,190,230,0.2)" stroke="#8fe3ff" strokeWidth={4} />
              <circle cx={222} cy={208} r={26} fill="#ff8a34" opacity={0.4} />
              <rect x={220} y={206} width={4} height={4} fill="#fff" />
            </svg>
            <div className="flex flex-col justify-between">
              <div>
                <Big size={94} color="#8fe3ff">375 m</Big>
                <Text size={26} className="mt-2">köhnə peykin bir xanası</Text>
              </div>
              <div>
                <Big size={130}>5 m</Big>
                <Text size={26} className="mt-2">yeni FireSat: içindəki o nöqtə. Bir otaq boyda alovu görür.</Text>
              </div>
            </div>
          </div>
          <Text size={29} className="mt-9">
            İlk üç peyk <Ink>7 iyul 2026-da</Ink> uçdu. 2030-a yaxın 50 peyk olacaq və Yerin hər nöqtəsinə{' '}
            <Ink>20 dəqiqədən bir</Ink> baxacaq.
          </Text>
        </div>
        <div className="absolute bottom-[54px] left-[60px] flex items-center gap-7">
          <div className="h-[190px] w-[190px] shrink-0 overflow-hidden rounded-full border-[4px] border-white/80">
            <Clip name="h_drone" alt="Tüstülü meşənin qarşısında kameralı dron" pos="center 45%" />
          </div>
          <Text size={27} className="w-[450px] [text-shadow:0_2px_12px_#000]">
            <Ink>Azərbaycanda</Ink> İsmayıllı meşələrində dron və süni intellekt sınaqdan keçir.
          </Text>
        </div>
      </div>
    ),
  },

  {
    id: 'chain',
    tone: 'ash',
    el: (
      <div className="absolute inset-0">
        <Photo src={`${P}tower.jpg`} alt="Meşədə yanğın müşahidə qülləsi" pos="center 12%" />
        <Shade css="linear-gradient(90deg, rgba(225,228,226,0.95) 0%, rgba(225,228,226,0.82) 28%, rgba(225,228,226,0) 42%), linear-gradient(270deg, rgba(8,14,11,0.97) 0%, rgba(8,14,11,0.9) 32%, rgba(8,14,11,0) 47%)" />
        <div className="absolute left-[66px] top-[52px] w-[540px]">
          <Title size={100}>
            Xəbər aşağıdan
            <br />
            qalxır
          </Title>
          <Big size={300} className="mt-7">112</Big>
          <Text size={28} className="mt-5 w-[470px]">
            Üç şeyi de: <Ink>haradasan, nə yanır, insan varmı.</Ink>
          </Text>
          <Text size={28} className="mt-3 w-[440px]">
            Yeri bilmirsən? Yolu, kəndi və ya çayı de.
          </Text>
        </div>
        <div className="absolute right-[60px] top-[52px] w-[530px] text-[#fffaf2]">
          <Title size={92} className="whitespace-nowrap">Əmr yuxarıdan</Title>
          <ol className="mt-5 space-y-3">
            {(
              [
                ['Prezident', 'ali rəhbərlik', 62],
                ['Baş Nazir', 'mülki müdafiənin rəhbəri', 58],
                ['FHN', 'qüvvə və texnika göndərir', 58],
                ['Rayon icra başçısı', 'ərazidə rəhbər odur', 54],
                ['Rayon qərargahı', '12–16 nəfər, sahədə', 54],
              ] as const
            ).map(([n, r, s]) => (
              <li key={n} className="border-l-[6px] border-[#ff8a34] py-[3px] pl-7">
                <Title size={s}>{n}</Title>
                <div className="mt-[2px] text-[26px] text-[#d6d6cf]">{r}</div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    ),
  },

  {
    id: 'air',
    tone: 'sky',
    el: (
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ background: 'linear-gradient(180deg,#04121f 0%,#0c3a56 38%,#3f7c95 62%,#d98b4c 88%,#f0a85c 100%)' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${P}be200_cut.webp`} alt="Be-200 təyyarəsi su buraxır" className="absolute left-[90px] top-[-190px] w-[1700px] max-w-none drop-shadow-[0_24px_30px_rgba(0,0,0,0.45)]" />
        <div className="absolute left-[70px] top-[56px] w-[700px]">
          <Title size={132}>
            12 ton su,
            <br />
            <Hot>14 saniyəyə</Hot>
          </Title>
          <Text size={29} className="mt-6 w-[560px]">
            Be-200 dayanmır: suyun üstü ilə sürüşüb çənini doldurur və yenidən havaya qalxır.
          </Text>
        </div>
        <div className="absolute bottom-[56px] left-[70px] w-[430px] text-[#0d0a07]">
          <Big size={190} color="#0d0a07">114 ton</Big>
          <p className="mt-3 text-[28px] font-medium leading-[1.35]">
            su, bir gündə 12 dəfəyə. Təyyarəmiz 2024-də Türkiyəyə kömək edirdi.
          </p>
        </div>
        <div className="absolute bottom-[56px] right-[60px] w-[440px] text-right text-[#0d0a07]">
          <Title size={62}>Göydən vaxt qazanırlar</Title>
          <p className="mt-2 text-[28px] font-medium leading-[1.35]">Su alovu zəiflədir. Yanğını isə yerdəki briqada bitirir.</p>
        </div>
      </div>
    ),
  },

  {
    id: 'you',
    tone: 'coal',
    el: (
      <div className="absolute inset-0 bg-black">
        {(
          [
            [0, 'polygon(0 0, 36% 0, 30% 100%, 0 100%)', <Photo key="a" src={`${P}haze.jpg`} alt="Tüstülü havada meşə" pos="left center" />, '-28%'],
            [1, 'polygon(36.5% 0, 69.5% 0, 63.5% 100%, 30.5% 100%)', <Photo key="b" src={`${P}road.jpg`} alt="Narıncı tüstünün altında yolda gedən maşın" pos="center bottom" />, '2%'],
            [2, 'polygon(70% 0, 100% 0, 100% 100%, 64% 100%)', <Clip key="c" name="h_town" alt="Tüstünün içində evlər" pos="center" />, '30%'],
          ] as const
        ).map(([k, cp, el, dx]) => (
          <div key={k} className="absolute inset-0" style={{ clipPath: cp }}>
            <div className="absolute bottom-[250px] top-0" style={{ left: dx, right: `calc(-1 * ${dx})` }}>
              {el}
            </div>
            <Shade css="linear-gradient(0deg, #000 28%, rgba(0,0,0,0.78) 40%, rgba(0,0,0,0.05) 60%, rgba(0,0,0,0.1) 78%, rgba(0,0,0,0.6) 100%)" />
          </div>
        ))}
        <Title size={112} className="absolute left-[70px] top-[46px]">
          Tüstü gördün. <Hot>İndi nə edirsən?</Hot>
        </Title>
        {(
          [
            ['Meşədəsən', 66, 400, ['Aşağı və yana çıx.', 'Yola və ya suya tərəf get.', 'Tüstüdə əyil. Video çəkmə.']],
            ['Maşındasan', 562, 420, ['Sıx tüstüyə girmə, geri dön.', 'Yol bağlıdır? Otsuz yerdə dur.', 'İçəridə qal, şüşələri bağla, əyil.']],
            ['Evdəsən', 1092, 450, ['Gözləmə, tez çıx.', 'Çanta: sənəd, dərman, su, fənər.', 'Qazı bağla. Əşya üçün qayıtma.']],
          ] as const
        ).map(([t, x, w, l]) => (
          <div key={t} className="absolute top-[488px]" style={{ left: x, width: w }}>
            <Title size={100}>{t}</Title>
            {l.map((line) => (
              <p key={line} className="mt-4 text-[29px] font-medium leading-[1.3]">
                {line}
              </p>
            ))}
          </div>
        ))}
      </div>
    ),
  },

  {
    id: 'smoke',
    tone: 'coal',
    el: (
      <div className="absolute inset-0">
        <Clip name="h_line" alt="Yuxarıdan: ağ tüstü yaşıl meşənin üstünə yayılır" pos="center" filter="grayscale(0.75) brightness(0.8)" />
        <Shade css="linear-gradient(90deg, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.62) 50%, rgba(0,0,0,0.78) 100%)" />
        <div className="absolute left-[70px] top-[56px] w-[900px]">
          <Title size={116}>
            Alov yaxını,
            <br />
            <Hot>tüstü uzağı</Hot> öldürür
          </Title>
          <div className="mt-12 flex items-end gap-8">
            <Big size={320} color="#fff">20</Big>
            <Title size={96} className="pb-3">
              saniyədə
              <br />
              bir insan
            </Title>
          </div>
          <Text size={30} className="mt-9 w-[760px]">
            Yanğın tüstüsünün çirkləndirdiyi hava ilə bağlı ildə <Ink>1,53 milyon</Ink> nəfər ölür. Çoxu alovu heç görmür.
          </Text>
        </div>
        <div className="absolute right-[70px] top-[70px] w-[440px]">
          <svg viewBox="0 0 440 400" className="w-full" role="img" aria-label="Saç telinin kəsiyi və tüstü hissəciyi eyni miqyasda">
            <defs>
              <radialGradient id="hair" cx="0.38" cy="0.35">
                <stop offset="0" stopColor="#a67a52" />
                <stop offset="0.75" stopColor="#5b3a22" />
                <stop offset="1" stopColor="#2b190d" />
              </radialGradient>
            </defs>
            <circle cx={230} cy={200} r={195} fill="url(#hair)" />
            <circle cx={28} cy={352} r={6.5} fill="#ffb54a" />
            <circle cx={28} cy={352} r={22} fill="none" stroke="#ffb54a" strokeWidth={4} />
            <text x={230} y={215} textAnchor="middle" fill="#fff" fontSize={38} fontWeight={700}>
              saç teli
            </text>
          </svg>
          <Text size={27} className="mt-3">
            <span className="font-semibold text-[#ffb54a]">O kiçik nöqtə</span> tüstü hissəciyidir: saçdan 30 dəfə nazik. Ağciyərdən
            qana keçir.
          </Text>
          <Text size={27} className="mt-4">
            <Ink>N95 maska</Ink> onu tutur. Yaş parça tutmur.
          </Text>
        </div>
      </div>
    ),
  },

  {
    id: 'water',
    tone: 'sky',
    el: (
      <div className="absolute inset-0">
        <div className="absolute inset-0">
          <Clip name="h_burnt" alt="Yanmış meşə, qara gövdələr" pos="center" filter="saturate(0.7) contrast(1.1)" />
        </div>
        <div className="absolute inset-0" style={{ clipPath: 'polygon(56% 0, 100% 0, 100% 100%, 46% 100%)' }}>
          <div className="absolute inset-y-0 right-0 w-[880px]">
            <Photo src={`${A}stream.jpg`} alt="Mütəxəssis çaydan su nümunəsi götürür" pos="45% center" />
          </div>
          <Shade css="linear-gradient(0deg, rgba(3,16,25,0.96) 0%, rgba(3,16,25,0.86) 42%, rgba(3,16,25,0) 66%)" />
        </div>
        <div className="absolute inset-0" style={{ clipPath: 'polygon(0 0, 55.6% 0, 45.6% 100%, 0 100%)' }}>
          <Shade css="linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.45) 45%, rgba(0,0,0,0.9) 100%)" />
        </div>
        <div className="absolute left-[70px] top-[52px] w-[760px]">
          <Title size={116}>
            Alov söndü.
            <br />
            <Hot>Növbə çayındır</Hot>
          </Title>
          <Text size={30} className="mt-6 w-[640px]">
            Yanmış torpaq suyu hopdurmur. İlk güclü yağış <Ink>külü və lili yamacdan çaya yuyur.</Ink>
          </Text>
        </div>
        <div className="absolute bottom-[56px] left-[70px] flex w-[620px] items-end gap-7">
          <Big size={190} color="#fff">4–7 il</Big>
          <Text size={28} className="pb-2">torpağın özünə gəlməsi. Ən təhlükəlisi birinci ildir.</Text>
        </div>
        <div className="absolute bottom-[52px] left-[850px] right-[56px]">
          <Title size={56}>Suların İstifadəsinə və Mühafizəsinə Dövlət Nəzarəti Xidməti</Title>
          <ul className="mt-5 space-y-3 text-[28px]">
            {[
              ['Nümunə götürür', 'suda nə var, bulanıbmı'],
              ['Sahili qoruyur', 'zibil və tikinti olmasın'],
              ['İzləyir', 'çay və göllərə daim baxır'],
            ].map(([t, d]) => (
              <li key={t} className="grid grid-cols-[235px_1fr]">
                <span className="font-semibold text-[#8fe3ff]">{t}</span>
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    ),
  },

  {
    id: 'project',
    tone: 'coal',
    el: (
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ background: 'radial-gradient(1200px 620px at 50% 42%, #4a1b06 0%, #180a04 52%, #000 100%)' }}
      >
        <div className="absolute inset-x-0 top-[206px] h-[430px]" style={{ perspective: 1500 }}>
          <div className="absolute left-[10px] top-[38px] h-[340px] w-[560px] overflow-hidden" style={{ transform: 'rotateY(34deg)' }}>
            <Photo src={`${P}film_service.jpg`} alt="3D filmdən kadr: su xidmətinin maşını" />
          </div>
          <div className="absolute right-[10px] top-[38px] h-[340px] w-[560px] overflow-hidden" style={{ transform: 'rotateY(-34deg)' }}>
            <Photo src={`${P}film_river.jpg`} alt="3D filmdən kadr: çaydan su nümunəsi götürənlər" />
          </div>
          <div className="absolute left-[430px] top-0 h-[416px] w-[740px] overflow-hidden shadow-[0_0_110px_rgba(255,110,30,0.6)]">
            <Photo src={`${P}film_fire.jpg`} alt="3D filmdən kadr: çayın o tayında yanan meşə" />
          </div>
        </div>
        <Title size={112} className="absolute inset-x-0 top-[50px] text-center">
          Bütün bunları <Hot>3D meşədə qurduq</Hot>
        </Title>
        <div className="absolute inset-x-[80px] bottom-[122px] grid grid-cols-3 gap-12 text-center">
          {[
            ['Film', 'Qığılcımdan ilk cücərtiyə: 4 dəqiqə'],
            ['Simulyasiya', 'Küləyi və yoxuşu dəyiş, yanğına bax'],
            ['Test', '4 əməliyyat, 10 sual, qərar səndədir'],
          ].map(([t, d]) => (
            <div key={t}>
              <Title size={62}>{t}</Title>
              <Text size={27} className="mt-1">
                {d}
              </Text>
            </div>
          ))}
        </div>
        <div className="absolute inset-x-0 bottom-[46px] text-center text-[38px] font-semibold text-[#ffc46b]">mese-yanginlari.vercel.app</div>
      </div>
    ),
  },

  {
    id: 'end',
    tone: 'leaf',
    el: (
      <div className="absolute inset-0">
        <Clip name="h_regrow" alt="Yanmış gövdələrin arasında böyüyən cavan ağaclar" pos="center" filter="saturate(1.2)" />
        <Shade css="linear-gradient(90deg, rgba(3,16,9,0.9) 0%, rgba(3,16,9,0.66) 42%, rgba(3,16,9,0) 70%), linear-gradient(0deg, rgba(3,16,9,0.94) 0%, rgba(3,16,9,0.6) 26%, rgba(3,16,9,0) 44%)" />
        <div className="absolute left-[70px] top-[60px] w-[900px]">
          <Title size={200}>
            Meşə
            <br />
            <Hot>qayıdır</Hot>
          </Title>
          <Text size={30} className="mt-6 w-[800px]">
            Cəbrayıldakı mərkəz ildə <Ink>2 milyon ting</Ink> yetişdirə bilir. Amma ağac onillərlə böyüyür, bir ocaq isə onu bir
            saata yandırır.
          </Text>
        </div>
        <div className="absolute inset-x-[70px] bottom-[56px] flex items-end justify-between">
          <div className="flex gap-14">
            {[
              ['Su ilə söndür', 'torpaqla yox'],
              ['112', 'tüstü görən kimi'],
              ['Aşağı və yana', 'yuxarı yox'],
            ].map(([t, d]) => (
              <div key={t}>
                <Title size={66} className="whitespace-nowrap">{t}</Title>
                <Text size={28}>{d}</Text>
              </div>
            ))}
          </div>
          <div className="whitespace-nowrap text-right text-[27px] font-semibold leading-[1.35]">
            Təşəkkür edirik
            <br />
            Xıdırov İdris
            <br />
            Paşayev Mübariz
          </div>
        </div>
      </div>
    ),
  },
];

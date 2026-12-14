'use client';

// Slides 1-13: the scale of it, who starts it, why it burns.

import React from 'react';
import { Big, Clip, DISPLAY, FireType, Hot, Ink, P, Photo, Shade, Text, Title, type Slide } from './deckKit';

const BIGGEST = [
  { km: 654, name: 'Arganil, Portuqaliya', clip: 'h_front', pos: '40% center' },
  { km: 401, name: 'Molesuelas, İspaniya', clip: 'h_embers', pos: '45% center' },
  { km: 114, name: 'Ribot, Fransa', clip: 'h_column', pos: '52% center' },
  { km: 37, name: 'Şabran', clip: 'h_crown', pos: '54% 70%' },
  { km: 0.14, name: 'Laçın', clip: '', pos: '' },
];
const R0 = 262 / Math.sqrt(654); // circle area follows burned area

export const SLIDES_A: Slide[] = [
  {
    id: 'title',
    tone: 'coal',
    el: (
      <div className="absolute inset-0">
        <h1 className="sr-only">Meşə yanğınları ilə mübarizə</h1>
        <Clip name="h_title" alt="Meşə yanğınları: yazı yanan dağ meşəsinin arxasında dayanır" />
        <Shade css="linear-gradient(0deg, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.5) 20%, rgba(0,0,0,0) 40%)" />
        <div className="absolute inset-x-[66px] bottom-[58px] flex items-end justify-between">
          <Title size={124}>ilə mübarizə</Title>
          <div className="pb-3 text-right text-[32px] font-semibold leading-[1.35]">
            Xıdırov İdris
            <br />
            Paşayev Mübariz
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'lacin',
    tone: 'coal',
    el: (
      <div className="absolute inset-0">
        <div className="absolute inset-y-0 left-[-150px] right-0">
          <Clip name="h_campfire" alt="Gecə yanan ocaq" pos="30% center" />
        </div>
        <Shade css="linear-gradient(90deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0.55) 40%, rgba(0,0,0,0.9) 62%, #000 100%)" />
        <div className="absolute left-[690px] right-[60px] top-[56px]">
          <Text size={30}>
            <Ink>Laçın, iyul 2025.</Ink> Kiçik bir ehtiyatsızlıq.
          </Text>
          <div className="mt-7 flex items-baseline gap-7">
            <Big size={120} color="var(--ink)">3</Big>
            <Title size={70}>nəfər</Title>
          </div>
          <div className="mt-2 flex items-baseline gap-7">
            <Big size={200} color="#ffc46b">1</Big>
            <Title size={100}>ocaq yandırdı</Title>
          </div>
          <div className="mt-1 flex items-baseline gap-8">
            <Big size={330}>14</Big>
            <Title size={106} className="whitespace-nowrap">hektar yandı</Title>
          </div>
          <Text size={30} className="mt-5">
            Bu, 20 futbol meydançası boydadır. Alovu FHN söndürdü, üç nəfər saxlanıldı. <Ink>Yanğınların çoxu belə başlayır.</Ink>
          </Text>
        </div>
      </div>
    ),
  },

  {
    id: 'globe',
    tone: 'coal',
    el: (
      <div className="absolute inset-0">
        <Clip name="g_globe" alt="Fırlanan Yer kürəsi, son yeddi günün yanğın nöqtələri üzərində parlayır" />
        <Shade css="linear-gradient(90deg, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.35) 38%, rgba(0,0,0,0) 52%)" />
        <div className="absolute left-[70px] top-[84px] w-[640px]">
          <Title size={128}>
            Yer bu həftə
            <br />
            <Hot>belə yanır</Hot>
          </Title>
          <Text size={29} className="mt-8 w-[540px]">
            Bu, çəkilmiş şəkil deyil, <Ink>real məlumatdır</Ink>. Hər parlaq nöqtə NASA peykinin 7–14 dekabr 2026-cı ildə gördüyü
            alovdur.
          </Text>
        </div>
        <div className="absolute bottom-[58px] left-[70px] w-[560px]">
          <Big size={170}>346 740</Big>
          <Text size={28} className="mt-4">
            isti nöqtə, cəmi bir peykdən, cəmi yeddi gündə. Meşə də var, otlaq və tarla da.
          </Text>
        </div>
      </div>
    ),
  },

  {
    id: 'paradox',
    tone: 'sky',
    el: (
      <div className="absolute inset-0">
        <Clip name="h_canada" alt="Kanada yanğınlarının tüstüsü kosmosdan" pos="center 30%" />
        <Shade css="linear-gradient(100deg, rgba(3,16,25,0.94) 0%, rgba(3,16,25,0.72) 46%, rgba(3,16,25,0.25) 78%, rgba(3,16,25,0.55) 100%)" />
        <Title size={112} className="absolute left-[70px] top-[60px]">
          Yanğın azalır, amma <Hot>ağırlaşır</Hot>
        </Title>
        <div className="absolute left-[70px] top-[250px] w-[640px]">
          <Big size={280} color="var(--ink)">−18%</Big>
          <Text size={30} className="mt-5">
            2025-ci il mövsümündə dünyada yanan sahə adi ildən bu qədər <Ink>az</Ink> olub.
          </Text>
        </div>
        <div className="absolute left-[800px] right-[50px] top-[400px]">
          <Big size={178}>19 629 km²</Big>
          <Text size={30} className="mt-5">
            Avropa İttifaqında isə <Ink>rekord</Ink> qırılıb. Azərbaycanın təxminən dörddə biri qədər yer yanıb.
          </Text>
        </div>
        <Text size={30} className="absolute bottom-[58px] left-[70px] w-[1300px]">
          <Ink>Niyə?</Ink> Quraqlıq və isti külək eyni vaxta düşəndə bir qığılcım bütöv vadini yandırır.
        </Text>
      </div>
    ),
  },

  {
    id: 'scale',
    tone: 'coal',
    el: (
      <div className="absolute inset-0 bg-black">
        <Title size={104} className="absolute left-[70px] top-[52px]">
          Beş yanğın, <Hot>eyni miqyasda</Hot>
        </Title>
        <div className="absolute inset-x-[58px] bottom-[58px] flex items-end justify-between">
          {BIGGEST.map((f) => {
            const r = Math.sqrt(f.km) * R0;
            return (
              <div key={f.name} className="flex flex-col items-center">
                {r < 120 && <Big size={f.km < 1 ? 64 : 84} className="mb-5">{String(f.km).replace('.', ',')}</Big>}
                <div
                  className="relative overflow-hidden rounded-full bg-[#ff8a34] shadow-[0_0_70px_rgba(255,110,30,0.45)]"
                  style={{ width: r * 2, height: r * 2 }}
                >
                  {f.clip && <Clip name={f.clip} alt="" pos={f.pos} filter="brightness(1.25) saturate(1.25)" />}
                  {r >= 120 && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                      <Big size={r * 0.72} color="#fff">{f.km}</Big>
                    </div>
                  )}
                </div>
                <div className="mt-6 whitespace-nowrap text-[26px] font-semibold">{f.name}</div>
              </div>
            );
          })}
        </div>
        <div className="absolute right-[60px] top-[190px] w-[440px] text-right">
          <Text size={28}>
            Rəqəmlər yanan sahədir, km². Fransada alov <Ink>8 saatdan az vaxtda</Ink> hər iki saniyədə bir futbol meydançası
            udurdu.
          </Text>
        </div>
      </div>
    ),
  },

  {
    id: 'azerbaijan',
    tone: 'sky',
    el: (
      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(1000px 760px at 64% 50%, #1c5f7e 0%, #0b2f45 45%, #031019 100%)' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${P}az.webp`}
          alt="Azərbaycanın peykdən görünüşü"
          className="absolute left-[530px] top-[24px] w-[1060px] drop-shadow-[0_30px_40px_rgba(0,0,0,0.65)]"
        />
        <div className="absolute left-[70px] top-[60px] w-[560px]">
          <Title size={100}>
            Yaşıl olan yer
            <br />
            <Hot>çox azdır</Hot>
          </Title>
        </div>
        <div className="absolute bottom-[58px] left-[70px] w-[470px]">
          <Big size={196} color="#b9ef6a">11,8%</Big>
          <Text size={29} className="mt-5">
            Azərbaycan ərazisinin bu qədəri meşədir. Təxminən 1 milyon hektar. <Ink>Hər hektar sayılır.</Ink>
          </Text>
        </div>
        {(
          [
            ['Böyük Qafqaz', '49%', 1150, 52],
            ['Kiçik Qafqaz', '34%', 730, 380],
            ['Talış', '15%', 1300, 736],
            ['Aran', '2%', 1085, 430],
          ] as const
        ).map(([n, v, x, y]) => (
          <div key={n} className="absolute [text-shadow:0_2px_14px_rgba(0,0,0,0.95),0_0_4px_rgba(0,0,0,0.9)]" style={{ left: x, top: y }}>
            <Big size={88} color="#fff">{v}</Big>
            <div className="mt-2 text-[27px] font-semibold">{n}</div>
          </div>
        ))}
      </div>
    ),
  },

  {
    id: 'sabran',
    tone: 'sky',
    el: (
      <div className="absolute inset-0">
        <Clip name="g_sabran" alt="Şabran dağlarının relyefi, 2022-ci ildə yanan sahə narıncı parlayır" />
        <Shade css="linear-gradient(180deg, rgba(3,12,18,0.82) 0%, rgba(3,12,18,0.35) 30%, rgba(3,12,18,0) 45%), linear-gradient(270deg, rgba(3,12,18,0.72) 0%, rgba(3,12,18,0) 42%)" />
        <Title size={116} className="absolute left-[70px] top-[52px]">
          Şabranın <Hot>yanıq izi</Hot>
        </Title>
        <Text size={28} className="absolute left-[70px] top-[184px] w-[620px]">
          Avqust 2022. Dağlar və sahə peyk məlumatından qurulub: <Ink>narıncı yer yanan yerdir.</Ink>
        </Text>
        <div className="absolute right-[70px] top-[60px] text-right">
          <Big size={190}>3711 ha</Big>
          <Text size={28} className="mt-4">
            Şabranda yandı. Bütün ölkədə: <Ink>5311 hektar.</Ink>
          </Text>
        </div>
        <div className="absolute bottom-[54px] right-[70px] flex gap-7">
          {(
            [
              ['shabran_before', '17 iyul'],
              ['shabran_after', '31 avqust'],
            ] as const
          ).map(([f, t]) => (
            <div key={f} className="text-center">
              <div className="h-[216px] w-[216px] overflow-hidden rounded-full border-[4px] border-white/85">
                <Photo src={`${P}${f}.jpg`} alt={`Şabran peykdən, ${t} 2022`} pos="62% center" />
              </div>
              <div className="mt-3 text-[25px] font-semibold">{t}</div>
            </div>
          ))}
        </div>
      </div>
    ),
  },

  {
    id: 'people',
    tone: 'coal',
    el: (
      <div className="absolute inset-0 bg-black">
        <FireType size={590} width={1010} height={490} className="absolute left-[56px] top-[20px]">
          96%
        </FireType>
        <div className="absolute left-[1110px] right-[50px] top-[90px]">
          <Title size={100}>
            Onu insan
            <br />
            başladır
          </Title>
          <Text size={29} className="mt-6">
            Avropa İttifaqında yanğınların 96%-ə qədəri insan əlindən çıxır. İldırımın payı çox azdır.
          </Text>
        </div>
        <svg viewBox="0 0 1480 150" className="absolute left-[60px] top-[530px] w-[1480px]" role="img" aria-label="Yüz kibritdən doxsan altısı yanır">
          <defs>
            <radialGradient id="mg">
              <stop offset="0" stopColor="#ff8a2a" stopOpacity="0.55" />
              <stop offset="1" stopColor="#ff8a2a" stopOpacity="0" />
            </radialGradient>
          </defs>
          {Array.from({ length: 100 }, (_, i) => {
            const lit = i < 96;
            const h = (i * 37) % 9;
            return (
              <g key={i} transform={`translate(${i * 14.8 + 7} ${h})`}>
                <rect x={-2} y={42} width={4} height={96 - h} fill={lit ? '#9a7442' : '#8fb4c2'} />
                {lit ? (
                  <>
                    <circle cx={0} cy={28} r={26} fill="url(#mg)" />
                    <path d="M0 2 C6 17 7 27 5.4 34 C4 42 -4 42 -5.4 34 C-7 27 -4 18 0 2Z" fill="#ff5a12" />
                    <path d="M0 19 C4 27 4 32 2.6 37 C1.4 40 -1.4 40 -2.6 37 C-4 32 -2.4 27 0 19Z" fill="#ffd76a" />
                  </>
                ) : (
                  <ellipse cx={0} cy={38} rx={4.6} ry={7} fill="#5fb5d4" />
                )}
              </g>
            );
          })}
        </svg>
        <div className="absolute inset-x-[60px] bottom-[52px] grid grid-cols-3 gap-14">
          {[
            ['Ocaq', 'Gedəndə köz qalır, külək onu oyadır.'],
            ['Ot yandırmaq', 'Tarladan meşəyə bir neçə dəqiqəyə keçir.'],
            ['Siqaret və şüşə', 'Quru ota atılan kötük kifayətdir.'],
          ].map(([t, d]) => (
            <div key={t}>
              <Title size={52}>{t}</Title>
              <Text size={26} className="mt-1">
                {d}
              </Text>
            </div>
          ))}
        </div>
      </div>
    ),
  },

  {
    id: 'campfire',
    tone: 'coal',
    el: (
      <div className="absolute inset-0">
        <Clip name="h_campfire" alt="Gecə yanan ocaq" pos="center 60%" filter="brightness(1.1)" />
        <div className="absolute inset-0 bg-[#042a40]/80" style={{ clipPath: 'polygon(0 0, 44% 0, 30% 100%, 0 100%)' }} />
        <div className="absolute inset-0 bg-[#5e1a02]/75" style={{ clipPath: 'polygon(52.5% 0, 100% 0, 100% 100%, 38.5% 100%)' }} />
        <Shade css="linear-gradient(0deg, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.9) 15%, rgba(0,0,0,0) 27%)" />
        <div className="absolute left-[66px] top-[66px]">
          <Title size={84}>Su tökdülər</Title>
          <Text size={27} className="mt-2">10 dəqiqə sonra</Text>
          <Big size={330} className="mt-10" color="#8fe3ff">47°</Big>
          <Text size={29} className="mt-8 w-[400px]">
            Krandan gələn isti su kimidir. <Ink>Təhlükə, demək olar ki, bitdi.</Ink>
          </Text>
        </div>
        <div className="absolute left-[850px] right-[60px] top-[66px]">
          <Title size={84}>Qumla örtdülər</Title>
          <Text size={27} className="mt-2">10 dəqiqə sonra</Text>
          <Big size={330} className="mt-10" color="#ffc15a">267°</Big>
          <Text size={29} className="mt-8">
            Tüstü yoxdur, sönmüş görünür, amma altı od kimidir. <Ink>8 saat sonra hələ 91° idi</Ink>: dərini 1 saniyəyə yandırır.
          </Text>
        </div>
        <div className="absolute bottom-[50px] left-[66px] right-[60px]">
          <Title size={66}>
            Qayda: <span className="text-[#8fe3ff]">su tök, qarışdır, yenə su tök</span>
          </Title>
        </div>
      </div>
    ),
  },

  {
    id: 'law',
    tone: 'coal',
    el: (
      <div className="absolute inset-0">
        <div className="absolute inset-y-0 right-0 w-[860px]">
          <Clip name="h_trunk" alt="Barmaqlığın arxasında alov" pos="76% center" />
          {Array.from({ length: 8 }, (_, i) => (
            <div
              key={i}
              className="absolute inset-y-0 w-[34px] shadow-[14px_0_26px_rgba(0,0,0,0.75)]"
              style={{ left: 96 + i * 100, background: 'linear-gradient(90deg,#0a0a0a 0%,#3a3d3f 30%,#777c80 42%,#26282a 62%,#050505 100%)' }}
            />
          ))}
        </div>
        <Shade css="linear-gradient(90deg, #000 46%, rgba(0,0,0,0.55) 58%, rgba(0,0,0,0) 74%)" />
        <div className="absolute left-[70px] top-[56px] w-[860px]">
          <Title size={112}>
            Bir ocaq
            <br />
            <Hot>neçə ildir?</Hot>
          </Title>
          <div className="mt-10 grid grid-cols-[408px_1fr] items-center gap-x-9 gap-y-9">
            <Big size={112} color="var(--ink)">20–30 ₼</Big>
            <Text size={28}>
              <Ink>Cərimə.</Ink> Meşədə yanğın qaydasını pozdun, amma heç nə yanmadı.
            </Text>
            <Big size={130} color="#ffc46b">4 ilədək</Big>
            <Text size={28}>
              <Ink>Həbs.</Ink> Ehtiyatsızlıqdan meşə yandı. Ziyan böyüdükcə illər artır: 1, 2, 4.
            </Text>
            <Big size={130}>8 ilədək</Big>
            <Text size={28}>
              <Ink>Həbs.</Ink> Qəsdən yandırdın. Üstünə ziyanın ən azı iki misli qədər cərimə gələ bilər.
            </Text>
          </div>
        </div>
        <Text size={25} className="absolute bottom-[52px] left-[70px]">
          Cinayət Məcəlləsi, maddə 260
        </Text>
      </div>
    ),
  },

  {
    id: 'flame',
    tone: 'coal',
    el: (
      <div className="absolute inset-0">
        <div className="absolute inset-y-0 left-[-40px] right-[-40px]">
          <Clip name="h_trunk" alt="Ağac gövdəsinin qarşısında alov" pos="center" />
        </div>
        <Shade css="linear-gradient(90deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.72) 40%, rgba(0,0,0,0) 62%, rgba(0,0,0,0) 80%, rgba(0,0,0,0.6) 100%)" />
        <div className="absolute left-[70px] top-[56px] w-[860px]">
          <Title size={116}>
            Odun yanmır.
            <br />
            <Hot>Onun qazı yanır</Hot>
          </Title>
          <Text size={29} className="mt-5 w-[720px]">
            Şam kimi: fitil yox, mumun buxarı yanır. Ağac da əvvəl quruyur, sonra qaz buraxır, sonra alışır.
          </Text>
        </div>
        <ol className="absolute bottom-[56px] left-[70px] w-[800px]">
          {(
            [
              ['100°', 'su buxarlanır, ağac quruyur', '#9fd8ea', 92],
              ['200°', 'odun parçalanır, qaz çıxır', '#ffd27a', 108],
              ['300°', 'qaz havaya qarışıb alışır', '#ff8a34', 126],
            ] as const
          ).map(([t, d, c, s]) => (
            <li key={t} className="flex items-center gap-9 pt-3">
              <Big size={s} color={c} className="w-[240px]">{t}</Big>
              <span className="text-[33px] font-semibold">{d}</span>
            </li>
          ))}
        </ol>
        <div className="absolute right-[56px] top-[70px] text-right">
          <Big size={104} color="#fff">300°</Big>
          <Text size={26} className="mt-2">alovun ucu</Text>
        </div>
        <div className="absolute bottom-[64px] right-[56px] text-right">
          <Big size={150}>1100°</Big>
          <Text size={26} className="mt-2">alovun dibi</Text>
        </div>
      </div>
    ),
  },

  {
    id: 'triangle',
    tone: 'coal',
    el: (
      <div className="absolute inset-0 bg-black">
        <div className="absolute left-[410px] top-[70px] h-[690px] w-[780px]" style={{ filter: 'drop-shadow(0 0 46px rgba(255,110,30,0.6))' }}>
          <div className="h-full w-full" style={{ clipPath: 'polygon(50% 0, 100% 100%, 0 100%)' }}>
            <Clip name="h_front" alt="Üçbucağın içində yanan meşə" pos="40% center" filter="brightness(1.35) saturate(1.3)" />
            <div className="absolute inset-0 mix-blend-overlay" style={{ background: 'linear-gradient(180deg,#ff8a2a 0%,#ff5a10 55%,#7a1c00 100%)' }} />
          </div>
        </div>
        <div className={`${DISPLAY} absolute left-[600px] top-[430px] w-[400px] text-center text-[96px] leading-[0.95] [text-shadow:0_4px_30px_#000]`}>
          Birini
          <br />
          götür
        </div>
        <div className="absolute left-[70px] top-[60px] w-[560px]">
          <Title size={100}>
            Yanğının
            <br />
            <Hot>üç ayağı var</Hot>
          </Title>
        </div>
        <div className="absolute left-[910px] top-[64px] w-[630px]">
          <Title size={74}>İstilik</Title>
          <Text size={28} className="mt-2">
            <Ink>Su götürür.</Ink> Buxara çevrilən su istini özü ilə aparır.
          </Text>
        </div>
        <div className="absolute left-[70px] top-[520px] w-[400px]">
          <Title size={74}>Yanacaq</Title>
          <Text size={28} className="mt-2">
            <Ink>Zolaq götürür.</Ink> Otu və xəzəli torpağa qədər qazıyırlar, alova yeməyə heç nə qalmır.
          </Text>
        </div>
        <div className="absolute left-[1190px] top-[520px] w-[360px]">
          <Title size={74}>Oksigen</Title>
          <Text size={28} className="mt-2">
            <Ink>Köpük və torpaq götürür.</Ink> Alovla havanın arasına örtük salırlar.
          </Text>
        </div>
        <div className="absolute inset-x-0 bottom-[46px] text-center text-[30px] font-semibold">
          Meşədə havanı bağlamaq olmur. Ona görə əsas silah su və zolaqdır.
        </div>
      </div>
    ),
  },

  {
    id: 'floors',
    tone: 'coal',
    el: (
      <div className="absolute inset-0 bg-black">
        {(
          [
            { x: 0, w: 480, top: 640, el: <Photo src={`${P}peat.jpg`} alt="Torf sahəsindən çıxan tüstü" pos="center 60%" /> },
            { x: 488, w: 520, top: 530, el: <Photo src={`${P}surface.jpg`} alt="Yerdə yanan xəzəl və ot" pos="center 78%" /> },
            { x: 1016, w: 584, top: 0, el: <Clip name="h_column" alt="Ağacların üstünə qalxan alov" pos="52% center" /> },
          ] as const
        ).map((c) => (
          <div key={c.x} className="absolute bottom-0" style={{ left: c.x, width: c.w, top: c.top }}>
            {c.el}
          </div>
        ))}
        <div className="absolute bottom-0 left-[1016px] h-[420px] w-[584px]" style={{ background: 'linear-gradient(0deg, rgba(0,0,0,0.94) 20%, rgba(0,0,0,0) 100%)' }} />
        <Title size={100} className="absolute left-[66px] top-[48px] whitespace-nowrap">
          Alovun boyu <Hot>silahı seçir</Hot>
        </Title>
        <div className="absolute left-[66px] top-[345px] w-[390px]">
          <Big size={104} className="pt-[6px]">0 m</Big>
          <Title size={60} className="mt-3">Torpaq altı</Title>
          <Text size={26} className="mt-2">
            Alov görünmür, köklər közərir. <Ink>Yeri su ilə doldururlar.</Ink>
          </Text>
        </div>
        <div className="absolute left-[520px] top-[215px] w-[480px]">
          <Big size={104} className="pt-[6px]">2,4 m-dək</Big>
          <Title size={60} className="mt-3">Yer üstü</Title>
          <Text size={26} className="mt-1">
            1,2 m-ə qədər əl aləti bəs edir. <Ink>Hündürdürsə, maşın və buldozer lazımdır.</Ink>
          </Text>
        </div>
        <div className="absolute bottom-[54px] left-[1056px] w-[510px]">
          <Big size={140}>2,4 m+</Big>
          <Title size={60} className="mt-3">Tac yanğını</Title>
          <Text size={26} className="mt-1">
            Ağacların başı ilə qaçır. Qabağına çıxmırlar, <Ink>uzaqda geniş zolaq açırlar.</Ink>
          </Text>
        </div>
      </div>
    ),
  },
];

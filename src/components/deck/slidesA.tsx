'use client';

// Slides 1-11: what burns, why it burns, how it travels.

import React from 'react';
import { ForestStratumDiagram } from '@/components/sections/ForestStratumDiagram';
import { SlopeFireDiagram } from '@/components/sections/SlopeFireDiagram';
import { A, Clip, Figure, Hot, Lead, P, Photo, Title, type Slide } from './deckKit';

const CC = 'Wikimedia Commons';

export const SLIDES_A: Slide[] = [
  {
    id: 'title',
    tone: 'night',
    photo: 'Video: NASA Scientific Visualization Studio',
    el: (
      <div className="absolute inset-0 grid grid-cols-[740px_1fr]">
        <div className="flex flex-col justify-between pl-[80px] pr-[40px] pt-[84px] pb-[96px]">
          <h1 className="text-[96px] font-bold leading-[1] tracking-tight">
            Meşə Yanğınları
            <br />
            <Hot>ilə Mübarizə</Hot>
          </h1>
          <div>
            <Lead className="max-w-[560px]">
              Yanğın necə başlayır, necə yayılır, onu kim dayandırır və meşə sonra necə qayıdır.
            </Lead>
            <div className="mt-12 flex gap-16 border-t border-[color:var(--line)] pt-7 text-[25px] font-semibold leading-[1.45]">
              <div>
                Xıdırov İdris
                <br />
                Paşayev Mübariz
              </div>
              <div>Mülki müdafiə</div>
            </div>
          </div>
        </div>
        <Clip name="v_night" alt="Gecə vaxtı yanan şam meşəsi" />
      </div>
    ),
  },

  {
    id: 'plan',
    tone: 'coal',
    photo: `Fotolar: ${CC}; sdnx.gov.az`,
    el: (
      <div className="absolute inset-0 flex flex-col">
        <div className="grid h-[550px] shrink-0 grid-cols-5 grid-rows-1 gap-[6px]">
          <Photo src={`${P}hirkan.jpg`} alt="Hirkan meşəsində çay" />
          <Photo src={`${P}pioneer.jpg`} alt="Meşənin üstündə nəhəng alov" pos="85% center" />
          <Photo src={`${P}bucket.jpg`} alt="Helikopter su boşaldır" pos="center 30%" />
          <Photo src={`${P}crew.jpg`} alt="Yanğınsöndürənlər" />
          <Photo src={`${A}stream.jpg`} alt="Mütəxəssis çaydan su nümunəsi götürür" pos="40% center" />
        </div>
        <div className="flex flex-1 flex-col px-[80px] pt-[44px]">
          <Title>Beş sualın cavabı</Title>
          <div className="mt-8 grid grid-cols-5 gap-8">
            {[
              ['Nəyi itiririk?', 'Dünyada və Azərbaycanda meşə və rəqəmlər'],
              ['Niyə yanır?', 'Səbəblər, yanma elmi və yayılma'],
              ['Kim söndürür?', 'Aşkarlama, komanda zənciri, texnika'],
              ['Biz nə edək?', 'Düzgün davranış və evakuasiya çantası'],
              ['Sonra nə olur?', 'Kül, çay, su nəzarəti və bərpa'],
            ].map(([t, d]) => (
              <div key={t}>
                <div className="text-[28px] font-bold leading-tight">{t}</div>
                <div className="mt-2 text-[21px] leading-[1.4] text-[color:var(--soft)]">{d}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'what',
    tone: 'ember',
    source: 'Mülki müdafiə mühazirələri',
    photo: `Foto: Pioneer yanğını, USDA / ${CC}`,
    el: (
      <div className="absolute inset-0 grid grid-cols-[800px_1fr]">
        <Photo src={`${P}pioneer.jpg`} alt="Ağacların üstündən qalxan alov divarı" pos="75% center" />
        <div className="flex flex-col justify-center px-[70px] pb-[50px]">
          <Title>
            Meşə yanğını <Hot>nəzarətsiz</Hot> yayılan yanğındır
          </Title>
          <Lead className="mt-8">
            Meşə, kol və ot sahəsini bürüyür. Ocaqdan fərqi budur: öz yolunu özü seçir və onu bir nəfər söndürə bilmir.
          </Lead>
          <div className="mt-10">
            <Figure v="Torpaq" width={160} size={36}>qoruyucu qatını itirir və suyu saxlaya bilmir.</Figure>
            <Figure v="Hava" width={160} size={36}>tüstü yüzlərlə kilometr gedir, nəfəs yollarına ziyan vurur.</Figure>
            <Figure v="Canlılar" width={160} size={36}>heyvanlar yuvasını, insanlar evini itirir.</Figure>
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'world',
    tone: 'night',
    source: 'FAO FRA 2025; EC JRC / EFFIS, 31.03.2026; UNEP, 2022',
    photo: 'Video: NASA SVS',
    el: (
      <div className="absolute inset-0 grid grid-cols-[1fr_560px]">
        <div className="flex flex-col pl-[80px] pr-[56px] pt-[68px] pb-[84px]">
          <Title>Meşələr daha güclü yanır</Title>
          <div className="mt-9 grid grid-cols-2 gap-12">
            <div>
              <div className="text-[76px] font-bold leading-none tracking-tight text-[color:var(--accent)]">127 mln ha</div>
              <p className="mt-4 text-[23px] leading-[1.45] text-[color:var(--soft)]">
                meşə hər il yanğından təsirlənir. Bu, Azərbaycanın ərazisindən təxminən 15 dəfə böyükdür.
              </p>
            </div>
            <div>
              <div className="text-[76px] font-bold leading-none tracking-tight text-[color:var(--accent)]">1,08 mln ha</div>
              <p className="mt-4 text-[23px] leading-[1.45] text-[color:var(--soft)]">
                2025-ci ildə Avropa İttifaqında yanıb. 2006-cı ildən aparılan ölçmələrdə rekorddur.
              </p>
            </div>
          </div>
          <div className="mt-auto">
            <div className="text-[26px] font-semibold">Ekstremal yanğınların sayı nə qədər arta bilər?</div>
            <div className="mt-5 flex items-end gap-10">
              {[
                ['2030', 14],
                ['2050', 30],
                ['2100', 50],
              ].map(([y, v]) => (
                <div key={y} className="flex w-[180px] flex-col">
                  <div className="text-[40px] font-bold leading-none">+{v}%</div>
                  <div
                    className="mt-3 bg-gradient-to-t from-[#9d0208] via-[#e85d04] to-[#faa307]"
                    style={{ height: Number(v) * 3.2 }}
                  />
                  <div className="mt-2 text-[23px] text-[color:var(--soft)]">{y}</div>
                </div>
              ))}
              <p className="flex-1 pb-9 text-[21px] leading-[1.45] text-[color:var(--soft)]">
                BMT-nin yuxarı həddə proqnozu. Səbəb iqlimin və torpaqdan istifadənin dəyişməsidir.
              </p>
            </div>
          </div>
        </div>
        <Clip name="v_blaze" alt="Ağacların üstündə nəhəng alov divarı" pos="22% center" />
      </div>
    ),
  },

  {
    id: 'azerbaijan',
    tone: 'sand',
    source: 'AZƏRTAC; ETSN (APA, 2022; Bakı Vaxtı, 18.08.2025)',
    photo: 'Fotolar: Vaflilit (Hirkan), Havin_HP (Qəbələ), CC BY-SA 4.0',
    el: (
      <div className="absolute inset-0 grid grid-cols-[640px_1fr]">
        <div className="grid min-h-0 grid-rows-[1.35fr_1fr] gap-[6px]">
          <div className="min-h-0">
            <Photo src={`${P}hirkan.jpg`} alt="Hirkan Milli Parkında çay və yaşıl meşə" />
          </div>
          <div className="min-h-0">
            <Photo src={`${P}gabala.jpg`} alt="Qəbələdə qarlı dağ meşəsi" />
          </div>
        </div>
        <div className="flex flex-col pl-[64px] pr-[80px] pt-[60px] pb-[72px]">
          <Title size={54}>Meşəmiz azdır, ona görə hər hektar vacibdir</Title>
          <div className="mt-7 flex items-center gap-8">
            <span className="text-[100px] font-bold leading-none tracking-tight text-[color:var(--accent)]">11,8%</span>
            <span className="text-[24px] leading-[1.35] text-[color:var(--soft)]">
              ölkə ərazisi meşədir,
              <br />
              bu, 1 milyon 21 min hektardır
            </span>
          </div>
          <div className="mt-9">
            <div className="text-[24px] font-semibold">Meşələr harada yerləşir? <span className="font-normal text-[color:var(--soft)]">Aran yerlərində cəmi 2%</span></div>
            <div className="mt-3 flex h-[62px] text-[25px] font-bold text-white">
              <div className="flex items-center bg-[#1f5a3c] pl-4" style={{ width: '49%' }}>49%</div>
              <div className="flex items-center bg-[#3a7346] pl-4" style={{ width: '34%' }}>34%</div>
              <div className="flex items-center bg-[#a8500f] pl-4" style={{ width: '15%' }}>15%</div>
              <div className="bg-[#5d4a38]" style={{ width: '2%' }} />
            </div>
            <div className="mt-2 flex text-[21px] text-[color:var(--soft)]">
              <div style={{ width: '49%' }}>Böyük Qafqaz</div>
              <div style={{ width: '34%' }}>Kiçik Qafqaz</div>
              <div style={{ width: '17%' }}>Talış</div>
            </div>
          </div>
          <div className="mt-auto">
            <Figure v="176" width={150}>
              meşə yanğını 2017–2022-ci illərdə olub, təxminən 2200 hektar sahəni əhatə edib.
            </Figure>
            <Figure v="20" width={150}>
              yanğın 2025-ci ilin avqustuna qədər meşə fondunda qeydə alınıb, 13,11 hektar zərər görüb.
            </Figure>
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'causes',
    tone: 'coal',
    source: 'Mülki müdafiə mühazirələri; ETSN, 2025',
    photo: 'Fotolar: Mehdi (CC BY-SA 3.0), U.S. Forest Service, Hallie Larsen / NPS',
    el: (
      <div className="absolute inset-0 grid grid-cols-[540px_1fr]">
        <div className="flex flex-col justify-between pl-[80px] pr-[40px] pt-[72px] pb-[96px]">
          <Title size={58}>Yanğını adətən insan başladır</Title>
          <div>
            <div className="whitespace-nowrap text-[92px] font-bold leading-none tracking-tight text-[color:var(--accent)]">
              80–95%
            </div>
            <Lead className="mt-5">
              yanğın insan səhvindən yaranır. Deməli, ən güclü söndürmə vasitəsi ehtiyatdır.
            </Lead>
          </div>
        </div>
        <div className="grid min-h-0 grid-rows-[440px_1fr] gap-[6px]">
          <div className="grid min-h-0 grid-cols-[1fr_360px]">
            <Photo src={`${P}campfire.jpg`} alt="Torpaqda yanan ocaq" />
            <div className="flex flex-col justify-center pl-8 pr-[60px]">
              <div className="text-[32px] font-bold">Ocaq</div>
              <p className="mt-2 text-[23px] leading-[1.45] text-[color:var(--soft)]">
                Sönmüş görünən köz saatlarla qaynar qalır. Külək onu oyadır.
              </p>
            </div>
          </div>
          <div className="grid min-h-0 grid-cols-2 gap-[6px]">
            <div className="flex min-h-0 flex-col">
              <div className="h-[295px]">
                <Photo src={`${P}lfire.jpg`} alt="Meşə cığırının yanında yanan quru budaqlar" pos="20% 75%" />
              </div>
              <p className="pt-4 pr-8 text-[23px] leading-[1.4] text-[color:var(--soft)]">
                <b className="text-[color:var(--ink)]">Ot və zibil yandırmaq.</b> Alov bir neçə dəqiqəyə meşəyə keçir.
              </p>
            </div>
            <div className="flex min-h-0 flex-col">
              <div className="h-[295px]">
                <Photo src={`${P}lightning.jpg`} alt="Quru çöldə ildırım" pos="60% 40%" />
              </div>
              <p className="pt-4 pr-8 text-[23px] leading-[1.4] text-[color:var(--soft)]">
                <b className="text-[color:var(--ink)]">İldırım.</b> Əsas təbii səbəbdir, çox vaxt adamsız yerdə başlayır.
              </p>
            </div>
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'science',
    tone: 'night',
    source: 'Mülki müdafiə mühazirələri; NWCG. Temperaturlar təxminidir',
    photo: 'Video: NASA SVS',
    el: (
      <div className="absolute inset-0 px-[80px] pt-[64px]">
        <div className="grid grid-cols-[1fr_640px] gap-14">
          <div className="flex flex-col justify-between">
            <Title>Odun özü yanmır, ondan çıxan qaz yanır</Title>
            <Lead>
              Yanğına üç şey lazımdır: <b className="text-[color:var(--ink)]">istilik, yanacaq və oksigen</b>. Su istiliyi
              alır, təmizlənmiş zolaq yanacağı kəsir, torpaq atmaq oksigeni bağlayır.
            </Lead>
          </div>
          <div className="h-[410px]">
            <Clip name="v_surface" alt="Meşə döşəməsində yanan budaqlar" />
          </div>
        </div>
        <div className="mt-[60px]">
          <div className="h-[26px] bg-gradient-to-r from-[#3b6f8f] via-[#faa307] to-[#b0140a]" />
          <div className="grid grid-cols-4 gap-10 pt-6">
            {[
              ['100 °C', 'Quruyur', 'Budaqdakı su buxarlanır. Nəm meşə buna görə çətin yanır.'],
              ['200–300 °C', 'Qaz buraxır', 'Odun parçalanır, yanar qaz çıxır. Buna piroliz deyilir.'],
              ['300 °C-dən sonra', 'Alışır', 'Qaz havadakı oksigenlə qarışıb alov verir.'],
              ['800–1000 °C', 'Yayılır', 'Alov qonşu ağacları qızdırır və dövr yenidən başlayır.'],
            ].map(([t, n, d]) => (
              <div key={n}>
                <div className="text-[25px] font-semibold text-[color:var(--accent)]">{t}</div>
                <div className="mt-1 text-[36px] font-bold leading-tight">{n}</div>
                <p className="mt-2 text-[22px] leading-[1.45] text-[color:var(--soft)]">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'types',
    tone: 'coal',
    source: 'Mülki müdafiə mühazirələri; NWCG',
    photo: `Fotolar: ${CC}`,
    el: (
      <div className="absolute inset-0 flex flex-col">
        <div className="px-[80px] pt-[56px]">
          <Title>Yanğının üç mərtəbəsi</Title>
        </div>
        <div className="mt-8 grid flex-1 grid-cols-[1fr_1.15fr_1.35fr] gap-[6px]">
          {[
            {
              m: <Photo src={`${P}peat.jpg`} alt="Torf sahəsindən çıxan tüstü" />,
              t: 'Yer altı',
              d: 'Torf və köklər alovsuz közərir. Həftələrlə, hətta qış boyu davam edə bilər.',
              s: 'ən gizli',
            },
            {
              m: <Photo src={`${P}surface.jpg`} alt="Yerdə yanan xəzəl və ot" />,
              t: 'Yer üstü',
              d: 'Xəzəl, ot və kol yanır. Yanğınların çoxu belə başlayır, söndürmək hələ asandır.',
              s: 'ən çox rast gəlinən',
            },
            {
              m: <Photo src={`${P}crown.jpg`} alt="Ağacların başını bürüyən alov" pos="right bottom" />,
              t: 'Tac yanğını',
              d: 'Alov ağacdan ağaca başların üstü ilə keçir. Qabağına çıxmaq olmaz, yalnız yandan və havadan söndürülür.',
              s: 'ən sürətli',
            },
          ].map((x) => (
            <div key={x.t} className="flex flex-col">
              <div className="h-[480px]">{x.m}</div>
              <div className="px-[32px] pt-6">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-[36px] font-bold">{x.t}</span>
                  <span className="text-[22px] font-semibold text-[color:var(--accent)]">{x.s}</span>
                </div>
                <p className="mt-2 text-[22px] leading-[1.45] text-[color:var(--soft)]">{x.d}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
  },

  {
    id: 'peat',
    tone: 'moss',
    source: 'Mülki müdafiə mühazirələri',
    photo: `Foto: ${CC}`,
    el: (
      <div className="absolute inset-0 grid grid-cols-[1fr_590px] gap-14 px-[80px] pt-[64px] pb-[76px]">
        <div className="flex min-h-0 flex-col">
          <Title>Torf yanğını: alov yoxdur, təhlükə var</Title>
          <div className="mt-8 min-h-0 flex-1">
            <Photo src={`${P}peat.jpg`} alt="Alov görünmür, torpaqdan tüstü çıxır" pos="center 65%" />
          </div>
          <div className="mt-[6px] bg-[#0b1e13]">
            <ForestStratumDiagram selected="ground" label="Torpaq altı yanğını: közərən köklər" />
          </div>
        </div>
        <div className="flex flex-col justify-between">
          <Lead>
            Torf çürümüş bitkilərdən yaranan yanar torpaqdır. O, yerin altında gizli közərir və uzaqda yenidən üzə çıxır. Yer
            içəridən boşalır, insan və texnika çökə bilər.
          </Lead>
          <div>
            <Figure v="50–60%" width={220} size={48}>torfun tərkibində karbon payı. Dünyada təxminən 500 mlrd ton torf var.</Figure>
            <Figure v="52–54 °C" width={220} size={48}>yayda torf səthinin istiliyi. 50 °C-dən sonra öz-özünə alışa bilər.</Figure>
            <Figure v="0,7–1 m" width={220} size={48}>dərinlikdə qanov qazılır ki, köz yerin altı ilə keçməsin.</Figure>
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'wind-slope',
    tone: 'night',
    source: 'CSIRO; CFA Victoria; Cruz və Alexander, 2019 (118 yanğın üzrə)',
    el: (
      <div className="absolute inset-0 grid grid-cols-[820px_1fr] gap-14 px-[80px] pt-[64px] pb-[72px]">
        <div className="flex min-h-0 flex-col">
          <Title size={54}>Külək və yoxuş sürəti artırır</Title>
          <Lead className="mt-5">
            Külək alovu əyir və közü qabağa aparır. Yoxuşda isti hava yuxarıdakı ağacları əvvəlcədən qızdırır.
          </Lead>
          <div className="mt-6 flex min-h-0 flex-1 items-end">
            <SlopeFireDiagram focus="wind" label="Yamacda yanğın: külək və közlər" />
          </div>
        </div>
        <div className="flex flex-col justify-between">
          <div>
            <div className="text-[30px] font-bold">Hər 10° yoxuş sürəti iki dəfə artırır</div>
            <div className="mt-5 flex items-end gap-6">
              {[
                ['Düz yer', 5, 30],
                ['10°', 10, 60],
                ['20°', 20, 120],
                ['30°', 40, 240],
              ].map(([a, v, h]) => (
                <div key={a} className="flex-1">
                  <div className="whitespace-nowrap text-[32px] font-bold leading-none">
                    {v} <span className="text-[21px] font-medium text-[color:var(--soft)]">km/saat</span>
                  </div>
                  <div className="mt-2 bg-gradient-to-t from-[#9d0208] to-[#f48c06]" style={{ height: Number(h) }} />
                  <div className="mt-2 text-[22px] text-[color:var(--soft)]">{a}</div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[21px] text-[color:var(--soft)]">Hesablama nümunəsi: düz yerdə 5 km/saat gedən yanğın</p>
          </div>
          <div>
            <Figure v="10%" width={170}>
              Güclü meşə yanğını küləyin sürətinin təxminən onda biri ilə gedir: 40 km/saat külək, 4 km/saat yanğın.
            </Figure>
            <Figure v={'< 25%'} width={170} size={54}>
              Hava rütubəti bundan aşağı düşəndə xəzəl və ot çox tez alışır.
            </Figure>
          </div>
        </div>
      </div>
    ),
  },

  {
    id: 'embers',
    tone: 'ember',
    source: 'Kilmore East yanğınının tədqiqatı (Avstraliya, 2009); CSIRO',
    photo: 'Videolar: RachnaChaudhary1 (CC BY-SA 4.0); Phoenix CZE (CC BY 4.0)',
    el: (
      <div className="absolute inset-0 flex flex-col">
        <div className="grid h-[560px] shrink-0 grid-cols-[1fr_620px] grid-rows-1 gap-[6px]">
          <Clip name="v_embers" alt="Gecə dağda iki ayrı alov xətti" />
          <Clip name="v_pyro" alt="Yanğının üstündə yaranan bulud" pos="60% 30%" />
        </div>
        <div className="grid flex-1 grid-cols-[1fr_620px] gap-[6px]">
          <div className="flex items-center gap-12 pl-[80px] pr-[50px] pb-[40px]">
            <div className="shrink-0 whitespace-nowrap text-[110px] font-bold leading-none tracking-tight text-[color:var(--accent)]">
              33 km
            </div>
            <div>
              <div className="text-[34px] font-bold leading-tight">Köz yanğını qabaqlayır</div>
              <p className="mt-2 text-[23px] leading-[1.45] text-[color:var(--soft)]">
                Avstraliyada külək yanan qabıqları bu qədər uzağa aparıb yeni yanğın başladıb. Ona görə çay və yol həmişə xilas
                etmir.
              </p>
            </div>
          </div>
          <div className="flex flex-col justify-center pl-8 pr-[60px] pb-[40px]">
            <div className="text-[34px] font-bold leading-tight">Yanğın öz buludunu yaradır</div>
            <p className="mt-2 text-[23px] leading-[1.45] text-[color:var(--soft)]">
              İsti hava yuxarı qalxıb pirokumulus buludu yaradır. O, küləyi dəyişir, hətta ildırım çaxdıra bilir.
            </p>
          </div>
        </div>
      </div>
    ),
  },
];

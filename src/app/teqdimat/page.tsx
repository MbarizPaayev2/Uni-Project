'use client';

// 15-slide presentation in the site's own design system (forest night +
// fire accents, mono HUD labels). Arrow keys / space / buttons to navigate,
// F for full screen. Slides are drawn on a 1600x900 canvas scaled to fit.

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { SlopeFireDiagram } from '@/components/sections/SlopeFireDiagram';
import { ForestStratumDiagram } from '@/components/sections/ForestStratumDiagram';

const P = '/teqdimat/';

// ─── Small building blocks ────────────────────────────────────
const Eyebrow: React.FC<{ n: number; children: React.ReactNode }> = ({ n, children }) => (
  <div className="flex items-center gap-3 font-mono text-[17px] uppercase tracking-[0.18em] text-fire-400">
    <span className="w-2.5 h-2.5 rounded-full bg-fire-600 shadow-fire-glow" />
    <span>{String(n).padStart(2, '0')} · {children}</span>
  </div>
);

const Title: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <h2 className={`text-[58px] leading-[1.05] font-bold text-text-primary tracking-tight ${className}`}>{children}</h2>
);

const Photo: React.FC<{ src: string; className?: string; pos?: string }> = ({ src, className = '', pos = 'center' }) => (
  <div className={`relative overflow-hidden rounded-[18px] border border-forest-700/70 shadow-forest-card ${className}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={P + src} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: pos }} />
    <div className="absolute inset-0 ring-1 ring-inset ring-white/5 rounded-[18px]" />
  </div>
);

const Card: React.FC<{ children: React.ReactNode; className?: string; accent?: string }> = ({ children, className = '', accent }) => (
  <div
    className={`rounded-[16px] border bg-forest-900/70 p-6 ${className}`}
    style={{ borderColor: accent ? `${accent}66` : 'rgba(45,106,79,0.55)' }}
  >
    {children}
  </div>
);

const Num: React.FC<{ v: string; label: string; note: string; color?: string }> = ({ v, label, note, color = '#f48c06' }) => (
  <div className="border-l-2 pl-6" style={{ borderColor: color }}>
    <div className="text-[76px] font-bold leading-none tracking-tight" style={{ color }}>{v}</div>
    <div className="mt-3 text-[22px] font-semibold text-text-primary">{label}</div>
    <div className="mt-1.5 text-[17px] text-text-secondary leading-snug">{note}</div>
  </div>
);

// ─── Slides ───────────────────────────────────────────────────
const slides: React.ReactNode[] = [
  // 1 · Title
  <div key="1" className="absolute inset-0 grid grid-cols-[1fr_760px]">
    <div className="flex flex-col justify-between p-[80px] pr-[56px]">
      <div className="flex items-center gap-3 font-mono text-[16px] uppercase tracking-[0.2em] text-forest-300">
        <span className="w-2.5 h-2.5 rounded-full bg-fire-600 shadow-fire-glow" />
        Mülki müdafiə · Təqdimat
      </div>
      <div>
        <div className="font-mono text-[18px] uppercase tracking-[0.22em] text-fire-400 mb-6">Fövqəladə hallar və ekosistem təhlükəsizliyi</div>
        <h1 className="text-[96px] font-bold leading-[0.98] tracking-tight text-text-primary">
          Meşə Yanğınları
          <br />
          <span className="bg-gradient-to-r from-fire-400 via-fire-500 to-ember-500 bg-clip-text text-transparent">ilə Mübarizə</span>
        </h1>
        <p className="mt-8 max-w-[640px] text-[24px] leading-relaxed text-text-secondary">
          Yanğın necə yaranır, nə onu sürətləndirir və mülki müdafiə insan həyatını necə qoruyur.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-6 border-t border-forest-700/60 pt-7">
        <div>
          <div className="font-mono text-[14px] uppercase tracking-[0.18em] text-text-muted">Tələbələr</div>
          <div className="mt-2 text-[23px] font-semibold text-text-primary">Xıdırov İdris</div>
          <div className="text-[23px] font-semibold text-text-primary">Paşayev Mübariz</div>
        </div>
        <div>
          <div className="font-mono text-[14px] uppercase tracking-[0.18em] text-text-muted">Fənn</div>
          <div className="mt-2 text-[23px] font-semibold text-text-primary">Mülki müdafiə</div>
          <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-fire-600/50 bg-fire-600/10 px-4 py-1.5 font-mono text-[15px] text-fire-400">
            Təcili xətt · 112
          </div>
        </div>
      </div>
    </div>
    <div className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={P + 'night.jpg'} alt="" className="absolute inset-0 w-full h-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-forest-950 via-forest-950/10 to-transparent" />
    </div>
  </div>,

  // 2 · Plan
  <div key="2" className="absolute inset-0 p-[80px] flex flex-col">
    <Eyebrow n={2}>Təqdimatın planı</Eyebrow>
    <Title className="mt-5">Bu gün nədən danışacağıq</Title>
    <div className="mt-12 grid grid-cols-3 gap-6 flex-1">
      {[
        ['01', 'Təhlükə', 'Meşə yanğını nədir, rəqəmlər və Azərbaycanda risk zonaları', 'fire3.jpg'],
        ['02', 'Yanğının elmi', 'Necə yanır, üç növ yanğın, torf yanğınları', 'crown.jpg'],
        ['03', 'Yayılma', 'Külək, temperatur, rütubət, bitki, relyef, yanacaq nəmliyi', 'night.jpg'],
        ['04', 'Dövlət sistemi', 'Mülki müdafiə zənciri və 8 mərhələli müdaxilə', 'airdrop.jpg'],
        ['05', 'Əhalinin qorunması', 'Nə etməli, nə etməməli, evakuasiya çantası', 'kit.jpg'],
        ['06', 'Platformamız', '3D simulyasiya, ssenarilər və bilik testi', 'site_sim.jpg'],
      ].map(([n, t, d, img]) => (
        <div key={n} className="rounded-[16px] border border-forest-700/60 bg-forest-900/60 overflow-hidden flex flex-col">
          <div className="relative h-[150px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={P + img} alt="" className="absolute inset-0 w-full h-full object-cover" />
          </div>
          <div className="p-5">
            <div className="font-mono text-[16px] text-fire-400">{n}</div>
            <div className="mt-1 text-[26px] font-bold text-text-primary">{t}</div>
            <div className="mt-1.5 text-[17px] text-text-secondary leading-snug">{d}</div>
          </div>
        </div>
      ))}
    </div>
  </div>,

  // 3 · What is a forest fire
  <div key="3" className="absolute inset-0 p-[80px] grid grid-cols-[1fr_640px] gap-14">
    <div className="flex flex-col">
      <Eyebrow n={3}>Əsas anlayış</Eyebrow>
      <Title className="mt-5">Meşə yanğını nədir?</Title>
      <p className="mt-7 text-[26px] leading-relaxed text-text-primary">
        Meşə, kol və ot ərazilərini bürüyən, <span className="text-fire-400 font-semibold">nəzarətsiz</span> yayılan yanğındır.
        Onu söndürmək üçün xüsusi texnika, peşəkar heyət və bir neçə xidmətin birgə işi lazımdır.
      </p>
      <div className="mt-auto grid grid-cols-2 gap-5">
        {[
          ['Sürətli yayılma', 'Güclü küləkdə cəbhə saatda kilometrlərlə irəliləyə bilər.'],
          ['Böyük ərazi', 'Bir gecədə minlərlə hektar meşə yana bilər.'],
          ['Tüstü və hava', 'Tüstü yüzlərlə km uzağa gedir, sağlamlığa ziyan vurur.'],
          ['Ekosistem', 'Onilliklər boyu yaranan meşə, yollar və evlər məhv olur.'],
        ].map(([t, d]) => (
          <Card key={t}>
            <div className="text-[22px] font-semibold text-fire-400">{t}</div>
            <div className="mt-1.5 text-[18px] text-text-secondary leading-snug">{d}</div>
          </Card>
        ))}
      </div>
    </div>
    <Photo src="fire3.jpg" className="h-full" pos="center 40%" />
  </div>,

  // 4 · Numbers
  <div key="4" className="absolute inset-0 grid grid-cols-[600px_1fr]">
    <div className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={P + 'burned.jpg'} alt="" className="absolute inset-0 w-full h-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-l from-forest-950 via-transparent to-transparent" />
    </div>
    <div className="p-[80px] pl-[64px] flex flex-col">
      <Eyebrow n={4}>Rəqəmlərlə</Eyebrow>
      <Title className="mt-5">Problem nə qədər böyükdür?</Title>
      <div className="mt-auto space-y-12">
        <Num v="127 mln ha" label="hər il yanan sahə" note="Dünyada meşə yanğınlarından zərər görən təxmini ərazi (FAO, 2022)." />
        <Num v="+50%" label="2100-cü ilədək artım" note="İqlim dəyişikliyi ilə ekstremal yanğınların sayının proqnozu (UNEP)." color="#dc2f02" />
        <Num v="80–95%" label="insan səbəbli" note="Yanğınların böyük hissəsi diqqətsizlikdən başlayır: ocaq, siqaret, zibil yandırma." color="#faa307" />
      </div>
    </div>
  </div>,

  // 5 · Azerbaijan
  <div key="5" className="absolute inset-0 p-[80px] flex flex-col">
    <Eyebrow n={5}>Azərbaycanda</Eyebrow>
    <div className="mt-5 flex items-end justify-between gap-10">
      <Title>Risk zonaları</Title>
      <p className="max-w-[640px] text-[21px] text-text-secondary leading-relaxed">
        Yayda yüksək temperatur, aşağı rütubət, güclü dağ küləkləri və sıx meşə zolaqları təhlükəni artırır.
      </p>
    </div>
    <div className="mt-10 grid grid-cols-[1.35fr_1fr] gap-6 flex-1">
      <Photo src="quba.jpg" className="h-full" />
      <div className="grid grid-rows-[1fr_auto] gap-6">
        <Photo src="sheki.jpg" className="h-full" pos="center 20%" />
        <div className="grid grid-cols-3 gap-3">
          {['Lənkəran–Astara', 'Quba–Xaçmaz', 'Şəki–Zaqatala'].map((z) => (
            <div key={z} className="rounded-[14px] border border-fire-600/50 bg-fire-600/10 px-3 py-4 text-center text-[19px] font-semibold text-fire-400">
              {z}
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>,

  // 6 · How fire burns
  <div key="6" className="absolute inset-0 p-[80px] flex flex-col">
    <Eyebrow n={6}>Yanğının elmi</Eyebrow>
    <Title className="mt-5">Yanğın necə yanır və yayılır?</Title>
    <div className="mt-10 grid grid-cols-[560px_1fr] gap-12 flex-1">
      <Card className="flex flex-col items-center justify-center" accent="#e85d04">
        <svg viewBox="0 0 400 360" className="w-[420px]">
          <polygon points="200,30 370,320 30,320" fill="rgba(232,93,4,0.12)" stroke="#e85d04" strokeWidth="3" />
          <text x="200" y="205" textAnchor="middle" fontSize="54">🔥</text>
          <text x="200" y="20" textAnchor="middle" fill="#faa307" fontSize="22" fontWeight="700">İstilik</text>
          <text x="70" y="350" textAnchor="middle" fill="#52b788" fontSize="22" fontWeight="700">Yanacaq</text>
          <text x="330" y="350" textAnchor="middle" fill="#93c5fd" fontSize="22" fontWeight="700">Oksigen</text>
        </svg>
        <p className="mt-2 text-center text-[19px] text-text-secondary">Üçündən birini götürsən, yanğın söndü.</p>
      </Card>
      <div className="grid grid-rows-3 gap-5">
        {[
          ['Radiasiya', 'Alovun istilik şüaları qarşıdakı ağacları əvvəlcədən qızdırır.', '#faa307'],
          ['Konveksiya', 'Qalxan isti hava yuxarıdakı yanacağı qurudur. Yoxuşda əsas sürətləndiricidir.', '#e85d04'],
          ['Konduksiya', 'Birbaşa təmasla ötürülmə. Torpaq altında közərməni saxlayır.', '#dc2f02'],
        ].map(([t, d, c]) => (
          <div key={t} className="flex items-center gap-7 rounded-[16px] border border-forest-700/60 bg-forest-900/60 px-7">
            <div className="text-[34px] font-bold w-[230px]" style={{ color: c }}>{t}</div>
            <div className="text-[21px] text-text-secondary leading-snug">{d}</div>
          </div>
        ))}
      </div>
    </div>
  </div>,

  // 7 · Three fire types (photos)
  <div key="7" className="absolute inset-0 p-[80px] flex flex-col">
    <Eyebrow n={7}>Təsnifat</Eyebrow>
    <Title className="mt-5">Üç növ yanğın: torpaqdan taca</Title>
    <div className="mt-10 grid grid-cols-3 gap-6 flex-1">
      {[
        ['Yer altı (torpaq)', 'Torf və köklər alovsuz közərir. Həftələrlə, hətta qış boyu davam edə bilər.', 'peat.jpg', '#60a5fa', 'Ən çətin söndürülən'],
        ['Yer üstü', 'Xəzəl, quru ot və kollar yanır. Yanğınların çoxu belə başlayır.', 'surface.jpg', '#faa307', 'Ən çox rast gəlinən'],
        ['Tac yanğını', 'Ağacların başı yanır, alov tacdan-taca sıçrayır.', 'crown.jpg', '#dc2f02', 'Ən sürətli və təhlükəli'],
      ].map(([t, d, img, c, tag]) => (
        <div key={t} className="flex flex-col rounded-[18px] border bg-forest-900/60 overflow-hidden" style={{ borderColor: `${c}66` }}>
          <div className="relative flex-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={P + img} alt="" className="absolute inset-0 w-full h-full object-cover" />
          </div>
          <div className="p-6">
            <div className="font-mono text-[14px] uppercase tracking-[0.15em]" style={{ color: c }}>{tag}</div>
            <div className="mt-1.5 text-[30px] font-bold text-text-primary">{t}</div>
            <div className="mt-2 text-[18px] text-text-secondary leading-snug">{d}</div>
          </div>
        </div>
      ))}
    </div>
  </div>,

  // 8 · Layers diagram + peat facts
  <div key="8" className="absolute inset-0 p-[80px] flex flex-col">
    <Eyebrow n={8}>Torf yanğınları</Eyebrow>
    <div className="mt-5 flex items-end justify-between gap-10">
      <Title>Görünməyən təhlükə</Title>
      <p className="max-w-[620px] text-[21px] text-text-secondary leading-relaxed">
        Torf yanğını səthdə alov olmadan torpağın altında gizli yanır və uzaq yerdən yenidən səthə çıxa bilər.
      </p>
    </div>
    <div className="mt-9 grid grid-cols-[1fr_440px] gap-10 flex-1">
      <Card className="flex items-center" accent="#60a5fa">
        <ForestStratumDiagram selected="ground" label="Torpaq altı yanğını: közərən köklər" />
      </Card>
      <div className="grid grid-rows-3 gap-5">
        <Num v="50–60%" label="karbon tərkibi" note="Dünyada ~500 mlrd ton torf ehtiyatı var." color="#60a5fa" />
        <Num v="> 50°C" label="öz-özünə alışma" note="Yayda torpaq səthi 52–54°C-yə çata bilər." color="#faa307" />
        <Num v="0.7–1 m" label="ayırıcı qanov" note="Yanğının torpaq altında keçməsinin qarşısını alır." color="#52b788" />
      </div>
    </div>
  </div>,

  // 9 · Spread factors with live diagram
  <div key="9" className="absolute inset-0 p-[80px] flex flex-col">
    <Eyebrow n={9}>Yanğının davranışı</Eyebrow>
    <Title className="mt-5">Yayılmanı sürətləndirən 6 amil</Title>
    <div className="mt-10 grid grid-cols-[1fr_700px] gap-10 flex-1">
      <div className="grid grid-cols-2 gap-4 content-start">
        {[
          ['Külək', 'Alovu əyir, közləri uzağa daşıyıb yeni ocaq yaradır.'],
          ['Temperatur', 'İsti hava yanacağı qızdırıb asan alışan edir.'],
          ['Rütubət', 'RH < 25% olanda xəzəl və ot çox tez alışır.'],
          ['Bitki sıxlığı', 'Sıx, fasiləsiz meşə yanğına "yol" verir.'],
          ['Relyef', 'Yoxuşda yanğın düzənlikdən qat-qat sürətlidir.'],
          ['Yanacaq nəmliyi', 'FMC < 10% olanda canlı bitki də yanır.'],
        ].map(([t, d], i) => (
          <Card key={t} className="!p-5">
            <div className="font-mono text-[14px] text-fire-400">0{i + 1}</div>
            <div className="text-[23px] font-bold text-text-primary">{t}</div>
            <div className="mt-1 text-[16.5px] text-text-secondary leading-snug">{d}</div>
          </Card>
        ))}
        <div className="col-span-2 rounded-[14px] border border-ember-700/60 bg-ember-700/15 px-5 py-4 text-[18px] text-text-primary leading-snug">
          Quru hava + isti + güclü külək + yoxuş + quru yanacaq birləşəndə yanğın qısa vaxtda <b className="text-fire-400">ekstremal</b> həddə çatır.
        </div>
      </div>
      <Card className="flex items-center !p-4" accent="#e85d04">
        <SlopeFireDiagram focus="wind" label="Yamacda yanğın: külək və közlər" />
      </Card>
    </div>
  </div>,

  // 10 · Civil defence chain
  <div key="10" className="absolute inset-0 p-[80px] flex flex-col">
    <Eyebrow n={10}>Dövlət sistemi</Eyebrow>
    <Title className="mt-5">Azərbaycanda mülki müdafiə zənciri</Title>
    <div className="mt-10 grid grid-cols-[1fr_520px] gap-12 flex-1">
      <div className="flex flex-col justify-between">
        {[
          ['Ali ümumi rəhbərlik', 'Azərbaycan Respublikasının Prezidenti'],
          ['Bilavasitə rəhbərlik', 'Baş Nazir (Mülki Müdafiə rəhbəri)'],
          ['Mərkəzi icra orqanı', 'Fövqəladə Hallar Nazirliyi (FHN)'],
          ['Ərazi və obyekt idarəetməsi', 'Şəhər / rayon icra hakimiyyətləri, obyekt rəhbərləri'],
          ['Rayon səviyyəsində', 'Rayon MM qərargahı (12–16 nəfər) və 6 ixtisaslaşmış dəstə'],
        ].map(([r, n], i) => (
          <div key={r} className="flex items-center gap-6">
            <div className="relative flex flex-col items-center">
              <div className="w-[54px] h-[54px] rounded-full border-2 border-fire-600 bg-forest-900 flex items-center justify-center font-mono text-[20px] text-fire-400">
                {i + 1}
              </div>
            </div>
            <div className="flex-1 rounded-[14px] border border-forest-700/60 bg-forest-900/60 px-6 py-4">
              <div className="font-mono text-[14px] uppercase tracking-[0.14em] text-text-muted">{r}</div>
              <div className="text-[23px] font-semibold text-text-primary">{n}</div>
            </div>
          </div>
        ))}
      </div>
      <Card className="flex flex-col" accent="#52b788">
        <div className="font-mono text-[15px] uppercase tracking-[0.16em] text-forest-300">Hüquqi baza</div>
        <div className="mt-6 space-y-6">
          {[
            ['1992', 'Prezidentin 73 №-li Fərmanı — Mülki Müdafiə əsasnaməsi'],
            ['1993', 'Beynəlxalq Mülki Müdafiə Təşkilatına üzvlük'],
            ['1 Mart', 'Ümumdünya Mülki Müdafiə Günü (1972-ci ildən)'],
            ['1998', '"Mülki müdafiə haqqında" Qanunun tətbiqi'],
          ].map(([y, t]) => (
            <div key={y} className="flex gap-5">
              <div className="w-[100px] shrink-0 text-[28px] font-bold text-fire-400">{y}</div>
              <div className="text-[19px] text-text-secondary leading-snug">{t}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  </div>,

  // 11 · 8-step response
  <div key="11" className="absolute inset-0 p-[80px] flex flex-col">
    <Eyebrow n={11}>Birlikdə</Eyebrow>
    <div className="mt-5 flex items-end justify-between gap-10">
      <Title>Yanğına müdaxilə: 8 mərhələ</Title>
      <p className="max-w-[560px] text-[20px] text-text-secondary leading-relaxed">
        Yanğınsöndürmə, meşə idarəsi, polis, təcili yardım və mülki müdafiə bir komanda kimi işləyir.
      </p>
    </div>
    <div className="mt-10 grid grid-cols-[1fr_560px] gap-10 flex-1">
      <div className="grid grid-cols-2 gap-4">
        {[
          ['Aşkarlama', 'Müşahidə qülləsi, peyk və ya 112-yə zəng.'],
          ['Qiymətləndirmə', 'Ölçü, alov gücü, hava və kəndlərə məsafə.'],
          ['Komanda mərkəzi', 'FHN texnika və briqadaları səfərbər edir.'],
          ['Sahə koordinasiyası', 'Rəhbər sektorları və tapşırıqları bölür.'],
          ['Birgə müdaxilə', 'Söndürmə, tibb, polis və MM paralel işləyir.'],
          ['Evakuasiya', 'Əhali təhlükəsiz yollarla çıxarılır.'],
          ['Resurs idarəsi', 'Su, briqada və hava dəstəyi yenilənir.'],
          ['Məlumatlandırma', 'Əhaliyə aydın, rəsmi göstərişlər verilir.'],
        ].map(([t, d], i) => (
          <div key={t} className="flex gap-4 rounded-[14px] border border-forest-700/60 bg-forest-900/60 px-5 py-3.5">
            <div className="font-mono text-[26px] font-bold text-fire-500 w-[40px]">{i + 1}</div>
            <div>
              <div className="text-[21px] font-semibold text-text-primary">{t}</div>
              <div className="text-[16px] text-text-secondary leading-snug">{d}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-rows-2 gap-5">
        <Photo src="airdrop.jpg" className="h-full" />
        <Photo src="hose.jpg" className="h-full" />
      </div>
    </div>
  </div>,

  // 12 · Protecting people
  <div key="12" className="absolute inset-0 p-[80px] flex flex-col">
    <Eyebrow n={12}>Əhalinin qorunması</Eyebrow>
    <Title className="mt-5">Nə etməli, nə etməməli?</Title>
    <div className="mt-8 flex items-center gap-6 rounded-[16px] border border-fire-600/60 bg-fire-600/10 px-8 py-5">
      <div className="text-[64px] font-bold text-fire-400 leading-none">112</div>
      <div className="text-[22px] text-text-primary leading-snug">
        Yanğın və ya tüstü görəndə yaxınlaşma, özün söndürməyə çalışma: <b>uzaqlaş, dərhal 112-yə zəng et</b> və rəsmi göstərişlərə əməl et.
      </div>
    </div>
    <div className="mt-6 grid grid-cols-[1fr_1fr_520px] gap-6 flex-1">
      <Card accent="#52b788">
        <div className="text-[24px] font-bold text-forest-300">✓ Etməli</div>
        <ul className="mt-4 space-y-3 text-[18.5px] text-text-secondary leading-snug">
          <li>• Ailə ilə 2 çıxış yolu və görüş nöqtəsi razılaşdır.</li>
          <li>• Evakuasiya çantasını əvvəlcədən hazırla.</li>
          <li>• Xəbərdarlıq gələn kimi gecikmədən çıx.</li>
          <li>• Tüstüdə yerə yaxın əyil, ağzını nəm parça ilə ört.</li>
        </ul>
      </Card>
      <Card accent="#dc2f02">
        <div className="text-[24px] font-bold text-ember-500">✕ Etməməli</div>
        <ul className="mt-4 space-y-3 text-[18.5px] text-text-secondary leading-snug">
          <li>• Peşəkar kimi alova müdaxilə etmək.</li>
          <li>• Foto-video üçün yanğına yaxınlaşmaq.</li>
          <li>• Evakuasiya göstərişini gecikdirmək.</li>
          <li>• Sıx tüstüdə sürətlə, qeyri-rəsmi yollarla getmək.</li>
        </ul>
      </Card>
      <Photo src="crew.jpg" className="h-full" />
    </div>
  </div>,

  // 13 · Go-bag
  <div key="13" className="absolute inset-0 grid grid-cols-[1fr_700px]">
    <div className="p-[80px] flex flex-col">
      <Eyebrow n={13}>Hazırlıq</Eyebrow>
      <Title className="mt-5">Təcili evakuasiya çantası</Title>
      <p className="mt-5 text-[21px] text-text-secondary">Yanğın mövsümündən əvvəl hazırla, qapının yanında saxla.</p>
      <div className="mt-10 rounded-[16px] border border-fire-600/50 bg-fire-600/10 px-6 py-5 text-[20px] text-text-primary leading-snug">
        Evakuasiya göstərişi gələndə <b className="text-fire-400">10 dəqiqə</b> ərzində evdən çıxmağa hazır olmalısan. Çanta hazırdırsa, vaxt itirmirsən.
      </div>
      <div className="mt-auto grid grid-cols-2 gap-4">
        {[
          ['📄', 'Sənədlər', 'Şəxsiyyət və əmlak sənədləri, su keçirməyən paketdə'],
          ['💧', 'Su və ərzaq', '3 günlük içməli su və tez xarab olmayan qida'],
          ['💊', 'Dərmanlar', 'Gündəlik dərmanlar və ilk yardım dəsti'],
          ['😷', 'N95 maska', 'Tüstüdən qorunmaq üçün respirator'],
          ['🔦', 'Enerji', 'Telefon, powerbank, fənər və nağd pul'],
          ['🗺️', 'Marşrut', 'Razılaşdırılmış 2 çıxış yolu və görüş nöqtəsi'],
        ].map(([i, t, d]) => (
          <div key={t} className="flex gap-4 rounded-[14px] border border-forest-700/60 bg-forest-900/60 px-5 py-4">
            <div className="text-[30px]">{i}</div>
            <div>
              <div className="text-[21px] font-semibold text-text-primary">{t}</div>
              <div className="text-[16px] text-text-secondary leading-snug">{d}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
    <div className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={P + 'kit.jpg'} alt="" className="absolute inset-0 w-full h-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-forest-950 via-transparent to-transparent" />
    </div>
  </div>,

  // 14 · Our platform
  <div key="14" className="absolute inset-0 p-[80px] flex flex-col">
    <Eyebrow n={14}>Layihəmiz</Eyebrow>
    <div className="mt-5 flex items-end justify-between gap-10">
      <Title>İnteraktiv 3D tədris platforması</Title>
      <p className="max-w-[560px] text-[20px] text-text-secondary leading-relaxed">
        Bütün bu bilikləri praktikada yoxlamaq üçün veb sayt hazırladıq.
      </p>
    </div>
    <div className="mt-10 grid grid-cols-[1.5fr_1fr] gap-6 flex-1">
      <Photo src="site_sim.jpg" className="h-full" />
      <div className="grid grid-rows-[1fr_auto] gap-6">
        <Photo src="site_scn.jpg" className="h-full" />
        <div className="grid grid-cols-3 gap-3">
          {[
            ['5', 'elmi-praktiki bölmə'],
            ['4', 'əməliyyat ssenarisi'],
            ['10', 'sual bilik testi'],
          ].map(([v, l]) => (
            <div key={l} className="rounded-[14px] border border-forest-700/60 bg-forest-900/60 px-4 py-4">
              <div className="text-[38px] font-bold text-fire-400 leading-none">{v}</div>
              <div className="mt-1.5 text-[15px] text-text-secondary leading-snug">{l}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>,

  // 15 · Conclusion
  <div key="15" className="absolute inset-0 grid grid-cols-[1fr_620px]">
    <div className="p-[80px] flex flex-col">
      <Eyebrow n={15}>Nəticə</Eyebrow>
      <h2 className="mt-5 text-[62px] leading-[1.05] font-bold text-text-primary tracking-tight">
        Hazırlıq, koordinasiya və
        <br />
        <span className="text-fire-400">vaxtında qərar</span> həyat xilas edir
      </h2>
      <div className="mt-10 grid grid-cols-3 gap-5">
        {[
          ['Erkən xəbər', 'Tüstünü görən kimi 112 — ilk dəqiqələr həlledicidir.'],
          ['Elmi yanaşma', 'Külək, relyef və rütubəti bilən doğru plan qurur.'],
          ['Hazır əhali', 'Planı və çantası olan ailə təhlükəsiz çıxır.'],
        ].map(([t, d], i) => (
          <Card key={t}>
            <div className="font-mono text-[16px] text-fire-400">0{i + 1}</div>
            <div className="mt-1 text-[23px] font-bold text-text-primary">{t}</div>
            <div className="mt-1.5 text-[17px] text-text-secondary leading-snug">{d}</div>
          </Card>
        ))}
      </div>
      <div className="mt-auto flex items-end justify-between border-t border-forest-700/60 pt-6">
        <div>
          <div className="text-[44px] font-bold text-text-primary">Diqqətiniz üçün təşəkkür edirik!</div>
          <div className="mt-1 text-[19px] text-text-secondary">Xıdırov İdris · Paşayev Mübariz · Mülki müdafiə</div>
        </div>
      </div>
      <div className="mt-5 font-mono text-[13px] text-text-muted leading-relaxed">
        Mənbələr: Mülki müdafiə mühazirələri · Fövqəladə halların təsnifatı slaydları · FAO · UNEP · WHO · FEMA · CDC · NWCG. Fotolar: Wikimedia Commons.
      </div>
    </div>
    <div className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={P + 'mountain.jpg'} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: 'center 60%' }} />
      <div className="absolute inset-0 bg-gradient-to-r from-forest-950 via-forest-950/10 to-transparent" />
    </div>
  </div>,
];

// ─── Deck shell ───────────────────────────────────────────────
export default function TeqdimatPage() {
  const [i, setI] = useState(0);
  const [scale, setScale] = useState(1);
  const n = slides.length;
  const go = useCallback((d: number) => setI((v) => Math.max(0, Math.min(n - 1, v + d))), [n]);

  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1600, (window.innerHeight - 64) / 900));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(1); }
      if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(-1); }
      if (e.key === 'Home') setI(0);
      if (e.key === 'End') setI(n - 1);
      if (e.key.toLowerCase() === 'f') {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [go, n]);

  return (
    <div className="fixed inset-0 bg-[#050d07] text-text-primary overflow-hidden select-none">
      <div className="absolute inset-x-0 top-0 bottom-16 flex items-center justify-center">
        <div
          className="relative shrink-0 overflow-hidden rounded-[10px] bg-forest-950 shadow-[0_30px_120px_rgba(0,0,0,0.6)]"
          style={{ width: 1600, height: 900, transform: `scale(${scale})` }}
        >
          {/* shared atmosphere: ember glow + HUD grid */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(900px 520px at 100% 0%, rgba(232,93,4,0.14), transparent 60%), radial-gradient(700px 500px at 0% 100%, rgba(45,106,79,0.22), transparent 60%)',
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none opacity-[0.05]"
            style={{ backgroundImage: 'linear-gradient(#52b788 1px, transparent 1px), linear-gradient(90deg, #52b788 1px, transparent 1px)', backgroundSize: '80px 80px' }}
          />
          {slides.map((s, k) => (
            <div
              key={k}
              className="absolute inset-0 transition-opacity duration-500"
              style={{ opacity: k === i ? 1 : 0, pointerEvents: k === i ? 'auto' : 'none' }}
              aria-hidden={k !== i}
            >
              {Math.abs(k - i) <= 1 ? s : null}
            </div>
          ))}
          {/* footer strip */}
          <div className="absolute left-[80px] right-[80px] bottom-[26px] flex items-center justify-between font-mono text-[13px] uppercase tracking-[0.16em] text-text-muted pointer-events-none">
            <span>Meşə yanğınları ilə mübarizə · Mülki müdafiə</span>
            <span className="text-fire-400">{String(i + 1).padStart(2, '0')} / {n}</span>
          </div>
          <div className="absolute left-0 bottom-0 h-[4px] bg-gradient-to-r from-fire-600 to-fire-400 transition-all duration-500" style={{ width: `${((i + 1) / n) * 100}%` }} />
        </div>
      </div>

      {/* controls */}
      <div className="absolute inset-x-0 bottom-0 h-16 flex items-center justify-center gap-3 px-4">
        <Link href="/" className="absolute left-4 rounded-full border border-forest-700/70 px-4 py-2 font-mono text-[12px] text-text-secondary hover:text-text-primary">
          ← Sayta qayıt
        </Link>
        <button type="button" onClick={() => go(-1)} disabled={i === 0} className="rounded-full border border-forest-700/70 px-4 py-2 text-sm disabled:opacity-30 hover:border-fire-600">
          ← Əvvəlki
        </button>
        <div className="flex gap-1.5">
          {slides.map((_, k) => (
            <button
              key={k}
              type="button"
              aria-label={`Slayd ${k + 1}`}
              onClick={() => setI(k)}
              className={`h-2 rounded-full transition-all ${k === i ? 'w-6 bg-fire-500' : 'w-2 bg-forest-700 hover:bg-forest-500'}`}
            />
          ))}
        </div>
        <button type="button" onClick={() => go(1)} disabled={i === n - 1} className="rounded-full bg-fire-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-30 hover:bg-fire-500">
          Növbəti →
        </button>
        <button
          type="button"
          onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void document.documentElement.requestFullscreen())}
          className="absolute right-4 rounded-full border border-forest-700/70 px-4 py-2 font-mono text-[12px] text-text-secondary hover:text-text-primary"
        >
          Tam ekran (F)
        </button>
      </div>
    </div>
  );
}

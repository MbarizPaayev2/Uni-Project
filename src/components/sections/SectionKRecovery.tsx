'use client';

import React, { useState } from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { SECTION_K_DATA } from '@/data/sections/recoveryContent';

export const SectionKRecovery: React.FC = () => {
  const [selected, setSelected] = useState(0);
  const { stages, service } = SECTION_K_DATA;
  const stage = stages[selected] ?? stages[0];

  return (
    <SectionContainer id="section-k" tone="moss" minHeight="90vh">
      <div className="space-y-14">
        <div className="max-w-3xl border-b border-forest-700/50 pb-6">
          <span className="text-label font-mono uppercase text-forest-300 block mb-2">
            {SECTION_K_DATA.eyebrow}
          </span>
          <h2 className="text-heading font-bold text-text-primary mb-2">{SECTION_K_DATA.title}</h2>
          <p className="text-body text-text-secondary">{SECTION_K_DATA.subtitle}</p>
        </div>

        {/* ── Stages: time runs from ash to green ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          <div
            className="lg:col-span-5 flex flex-col"
            role="tablist"
            aria-label="Yanğından sonrakı mərhələlər"
            aria-orientation="vertical"
          >
            {stages.map((item, idx) => {
              const active = idx === selected;
              return (
                <button
                  key={item.title}
                  type="button"
                  role="tab"
                  id={`recovery-tab-${idx}`}
                  aria-selected={active}
                  aria-controls="recovery-panel"
                  onClick={() => setSelected(idx)}
                  className={[
                    'relative flex-1 text-left pl-7 pr-4 py-4 border-l-2 transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500',
                    active
                      ? 'border-fire-500 bg-fire-600/10'
                      : 'border-forest-700/70 hover:border-forest-400 hover:bg-forest-900/50',
                  ].join(' ')}
                >
                  <span
                    className={`block text-[11px] font-mono uppercase ${active ? 'text-fire-400' : 'text-text-muted'}`}
                  >
                    {item.when}
                  </span>
                  <span
                    className={`block mt-1 text-lg font-semibold ${active ? 'text-text-primary' : 'text-text-secondary'}`}
                  >
                    {item.title}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            id="recovery-panel"
            role="tabpanel"
            aria-labelledby={`recovery-tab-${selected}`}
            className="lg:col-span-7"
          >
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={stage.photo}
                alt={stage.alt}
                loading="lazy"
                className="w-full aspect-[16/9] object-cover rounded-card"
              />
              <figcaption className="mt-1.5 text-[11px] font-mono text-text-muted text-right">
                {stage.credit}
              </figcaption>
            </figure>
            <p className="mt-3 text-body text-text-primary leading-relaxed">{stage.desc}</p>
            <p className="mt-3 text-sm text-text-secondary leading-relaxed">
              <span className="font-semibold text-fire-400">Siz nə etməlisiniz: </span>
              {stage.action}
            </p>
          </div>
        </div>

        {/* ── The state service that checks the water ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start border-t border-forest-700/50 pt-12">
          <figure className="lg:col-span-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={service.photo}
              alt="Xidmətin avtomobili və yanında sənəd yazan iki əməkdaş"
              loading="lazy"
              className="w-full rounded-card"
            />
            <figcaption className="mt-1.5 text-[11px] font-mono text-text-muted">{service.photoCredit}</figcaption>
          </figure>
          <div className="lg:col-span-7 space-y-6">
            <div>
              <span className="text-xs font-mono text-sky-300">{service.parent}</span>
              <h3 className="mt-1.5 text-2xl font-bold text-text-primary leading-snug">{service.name}</h3>
              <p className="mt-3 text-body text-text-secondary leading-relaxed">{service.why}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">
              <div>
                <h4 className="text-sm font-semibold text-text-primary mb-3">Rəsmi vəzifələri</h4>
                <ul className="space-y-2.5 text-sm text-text-secondary">
                  {service.duties.map((duty) => (
                    <li key={duty} className="flex gap-3">
                      <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" aria-hidden />
                      {duty}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="text-sm font-semibold text-text-primary mb-3">Qısa tarix</h4>
                <dl className="space-y-2.5 text-sm">
                  {service.dates.map(([year, text]) => (
                    <div key={year} className="flex gap-4">
                      <dt className="font-mono font-bold text-sky-300 shrink-0">{year}</dt>
                      <dd className="text-text-secondary">{text}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
            <a
              href={service.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-sm font-medium text-sky-300 underline underline-offset-4 hover:text-sky-200"
            >
              Xidmətin rəsmi saytı: sdnx.gov.az
            </a>
          </div>
        </div>
      </div>
    </SectionContainer>
  );
};

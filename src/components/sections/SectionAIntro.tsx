'use client';

import React, { useEffect, useRef } from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Badge } from '@/components/ui/Badge';
import { AlertTriangleIcon } from '@/components/ui/Icons';
import { SECTION_A_DATA } from '@/data/sections/educationalContent';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { getGsapWithScrollTrigger } from '@/lib/gsap';

export const SectionAIntro: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion || !containerRef.current) return;
    const { gsap } = getGsapWithScrollTrigger();

    const ctx = gsap.context(() => {
      gsap.from('[data-a-reveal]', {
        y: 22,
        opacity: 0,
        duration: 0.7,
        stagger: 0.1,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 92%',
          once: true,
        },
      });
    }, containerRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <SectionContainer id="section-a" tone="moss" minHeight="85vh">
      <div ref={containerRef} className="space-y-14">
        {/* ── Section Eyebrow + Editorial Header ── */}
        <div data-a-reveal className="border-b border-forest-700/50 pb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-label font-mono uppercase text-forest-300 block mb-2">
              {SECTION_A_DATA.eyebrow}
            </span>
            <h2 className="text-heading font-bold text-text-primary">
              {SECTION_A_DATA.title}
            </h2>
          </div>
          <Badge variant="info">FAO · UNEP · WHO</Badge>
        </div>

        {/* ── Main 12-Column Asymmetric Split: Narrative Left · Monumental Ledger Right ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Narrative & Azerbaijan Regional Focus */}
          <div data-a-reveal className="lg:col-span-7 space-y-7">
            <p className="text-xl sm:text-2xl text-text-primary font-medium leading-relaxed">
              {SECTION_A_DATA.lead}
            </p>
            <p className="text-body text-text-secondary">
              {SECTION_A_DATA.body}
            </p>

            {/* Why Dangerous — Crisp Architectural Grid Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 pt-4 border-t border-forest-700/40">
              {SECTION_A_DATA.dangerFactors.map((item) => (
                <div key={item.title} className="border-l-2 border-forest-500/70 pl-4">
                  <h3 className="text-sm font-semibold text-text-primary mb-1">
                    {item.title}
                  </h3>
                  <p className="text-sm text-text-secondary leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>

            {/* Azerbaijan Local Context */}
            <div className="pt-5 border-t border-forest-700/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-mono uppercase tracking-wider text-fire-400">
                  {SECTION_A_DATA.azerbaijanContext.title}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {SECTION_A_DATA.azerbaijanContext.regions.map((region) => (
                    <span
                      key={region}
                      className="text-xs font-mono px-2.5 py-0.5 rounded-pill bg-forest-800/80 border border-forest-700 text-text-primary"
                    >
                      {region}
                    </span>
                  ))}
                </div>
              </div>
              <p className="text-sm text-text-secondary leading-relaxed">
                {SECTION_A_DATA.azerbaijanContext.text}
              </p>
            </div>
          </div>

          {/* Right Column: Monumental Global Data Ledger (NO generic SaaS cards) */}
          <div
            data-a-reveal
            className="lg:col-span-5 divide-y divide-forest-700/60 border-y border-forest-700/60"
          >
            {SECTION_A_DATA.stats.map((stat) => (
              <div key={stat.id} className="py-6 first:pt-2 last:pb-2 space-y-2">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-4xl sm:text-5xl font-extrabold tracking-tight text-gradient-fire tabular-nums">
                    {stat.figure}
                  </span>
                  <span className="text-label font-mono uppercase text-text-muted">
                    {stat.unit}
                  </span>
                </div>
                <p className="text-sm font-medium text-text-primary">
                  {stat.description}
                </p>
                <p className="text-xs text-text-secondary leading-relaxed">
                  {stat.nuance}
                </p>
                <span className="inline-block text-[11px] font-mono text-text-muted pt-1">
                  {stat.source}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Restrained Safety Note Bar ── */}
        <div
          data-a-reveal
          className="flex items-start gap-3.5 border-l-2 border-fire-500 bg-forest-900/50 px-5 py-4 rounded-r-hud"
        >
          <AlertTriangleIcon className="w-5 h-5 text-fire-400 shrink-0 mt-0.5" />
          <p className="text-sm text-text-primary leading-relaxed">
            {SECTION_A_DATA.safetyNote}
          </p>
        </div>
      </div>
    </SectionContainer>
  );
};

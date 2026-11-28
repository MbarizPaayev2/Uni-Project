'use client';

import React from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Badge } from '@/components/ui/Badge';
import { mvpQuizQuestions } from '@/data/quiz/mvpQuiz';

export const SectionQuizFrame: React.FC = () => {
  const sourceTags = Array.from(
    new Set(mvpQuizQuestions.map((q) => q.sourceTag))
  );

  return (
    <SectionContainer id="quiz" tone="moss" minHeight="65vh">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center border-y border-forest-700/50 py-10">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-label font-mono uppercase text-forest-300">
              Bilik Yoxlanışı · UI Bünövrəsi
            </span>
            <Badge variant="muted">İnteraktiv Test: Phase 8</Badge>
          </div>
          <h2 className="text-heading font-bold text-text-primary">
            Mülki Müdafiə və Yanğın Elmi Testi
          </h2>
          <p className="text-body text-text-secondary max-w-2xl">
            Bütün tədris bölmələrini əhatə edən {mvpQuizQuestions.length} MVP sual
            bazası hazırlanıb. Hər sual dərhal izahlı geribildirim, akademik mənbə
            etiketi və klaviatura ilə tam əlçatan interfeyslə Phase 8-də
            birləşdiriləcək.
          </p>
        </div>

        <div className="lg:col-span-5 space-y-4 lg:border-l border-forest-700/50 lg:pl-8">
          <div className="flex items-baseline justify-between border-b border-forest-700/40 pb-3">
            <span className="text-xs font-mono uppercase text-text-muted">
              Sual Bankı (MVP)
            </span>
            <span className="text-3xl font-mono font-bold text-fire-400">
              {mvpQuizQuestions.length} sual
            </span>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-mono uppercase text-text-muted block">
              Mənbə Təsnifatı Etiketləri
            </span>
            <div className="flex flex-wrap gap-2">
              {sourceTags.map((tag) => (
                <Badge key={tag} variant="info">
                  {tag}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </div>
    </SectionContainer>
  );
};

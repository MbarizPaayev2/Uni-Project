'use client';

import React, { useEffect } from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { mvpQuizQuestions } from '@/data/quiz/mvpQuiz';
import { useQuizStore } from '@/store/quizStore';
import type { QuizQuestion } from '@/types';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const DIFFICULTY_LABELS: Record<QuizQuestion['difficulty'], { label: string; variant: 'safe' | 'warning' | 'info' }> = {
  basic: { label: 'Əsas', variant: 'safe' },
  understanding: { label: 'Anlama', variant: 'info' },
  applied: { label: 'Tətbiq', variant: 'warning' },
  scenario: { label: 'Ssenari', variant: 'warning' },
};

export const SectionQuizFrame: React.FC = () => {
  const {
    phase,
    config,
    questions,
    currentIndex,
    answers,
    results,
    updateConfig,
    startQuiz,
    answerQuestion,
    nextQuestion,
    prevQuestion,
    goToQuestion,
    finishQuiz,
    enterReview,
    exitReview,
    resetQuiz,
  } = useQuizStore();

  const currentQuestion = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const selectedOption =
    currentQuestion && Object.prototype.hasOwnProperty.call(answers, currentQuestion.id)
      ? answers[currentQuestion.id]
      : undefined;
  const isAnswered = typeof selectedOption === 'number';
  const isCorrect = isAnswered && currentQuestion && selectedOption === currentQuestion.correctIndex;

  const sourceTags = Array.from(new Set(mvpQuizQuestions.map((q) => q.sourceTag)));
  const countOptions = [5, 10, mvpQuizQuestions.length];

  // Keyboard support (1-4 to select option, ArrowLeft/ArrowRight to navigate) when ACTIVE
  useEffect(() => {
    if (phase !== 'ACTIVE' || !currentQuestion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      // Only handle keys if user is scrolled near #quiz
      const el = document.getElementById('quiz');
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const inView = rect.top < window.innerHeight * 0.8 && rect.bottom > window.innerHeight * 0.2;
      if (!inView) return;

      const num = Number(e.key);
      if (num >= 1 && num <= currentQuestion.options.length && !isAnswered) {
        answerQuestion(currentQuestion.id, num - 1);
      } else if (e.key === 'ArrowRight' && isAnswered) {
        nextQuestion();
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        prevQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, currentQuestion, currentIndex, isAnswered, answerQuestion, nextQuestion, prevQuestion]);

  const handleReturnToLearning = () => {
    const target = document.getElementById('section-a');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleExportResults = () => {
    if (!results) return;
    const lines = [
      'Mülki Müdafiə — Meşə Yanğınları Bilik Yoxlanışı Nəticəsi',
      `Tarix: ${new Date().toLocaleString('az-AZ')}`,
      `Ümumi Nəticə: ${results.correctCount} / ${results.total} (${results.percentage}%)`,
      `Keçid Həddi: ${results.passThresholdPercent}% — Status: ${results.passed ? 'KEÇDİ' : 'TƏKRAR CƏHD'}`,
      `Doğru: ${results.correctCount} | Yanlış: ${results.incorrectCount} | Cavabsız: ${results.unansweredCount}`,
      '',
      'Mövzular Üzrə Təhlil:',
      ...results.topicBreakdown.map(
        (t) => `- ${t.labelAz}: ${t.correct}/${t.total} (${t.accuracyPercent}%)`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mulki-mudafie-test-neticesi.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <SectionContainer id="quiz" tone="moss" minHeight="75vh">
      <div className="border-y border-forest-700/50 py-10" data-testid="quiz-section">
        {/* ── INTRO PHASE ── */}
        {phase === 'INTRO' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-label font-mono uppercase text-forest-300">
                  Bilik Yoxlanışı · İnteraktiv Test
                </span>
                <Badge variant="info">{mvpQuizQuestions.length} Sual Bazası</Badge>
              </div>
              <h2 className="text-heading font-bold text-text-primary">
                Mülki Müdafiə və Yanğın Elmi Testi
              </h2>
              <p className="text-body text-text-secondary max-w-2xl">
                Yanğın elmi, meşə ekosistemləri, yayılma amilləri, fövqəladə müdaxilə və 3D
                simulyasiya biliklərinizi yoxlayın. Hər cavabdan sonra dərhal izahlı geribildirim
                və sonda mövzular üzrə təhlil təqdim olunur.
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {sourceTags.map((tag) => (
                  <Badge key={tag} variant="muted">
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-5 rounded-hud border border-forest-700/60 bg-forest-950/60 p-6">
              <div className="space-y-2">
                <span className="text-xs font-mono uppercase text-text-muted block">
                  Sual Sayı
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {countOptions.map((cnt) => {
                    const active = config.questionCount === cnt;
                    return (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => updateConfig({ questionCount: cnt })}
                        className={[
                          'py-2 rounded-hud text-xs font-mono border transition-colors',
                          active
                            ? 'bg-fire-600/25 border-fire-500 text-fire-300 font-semibold'
                            : 'bg-forest-900/60 border-forest-700/60 text-text-secondary hover:border-forest-500',
                        ].join(' ')}
                      >
                        {cnt} sual
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-mono uppercase text-text-muted block">
                  Keçid Həddi
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[60, 70, 80].map((pct) => {
                    const active = config.passThresholdPercent === pct;
                    return (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => updateConfig({ passThresholdPercent: pct })}
                        className={[
                          'py-2 rounded-hud text-xs font-mono border transition-colors',
                          active
                            ? 'bg-emerald-600/20 border-emerald-400 text-emerald-300 font-semibold'
                            : 'bg-forest-900/60 border-forest-700/60 text-text-secondary hover:border-forest-500',
                        ].join(' ')}
                      >
                        {pct}%
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-hud border border-forest-700/50 bg-forest-900/40 px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs text-text-secondary">
                  Sualları və variantları qarışdır
                </span>
                <input
                  type="checkbox"
                  checked={config.shuffleQuestions}
                  onChange={(e) =>
                    updateConfig({
                      shuffleQuestions: e.target.checked,
                      shuffleOptions: e.target.checked,
                    })
                  }
                  className="accent-fire-500 w-4 h-4"
                />
              </label>

              <Button
                variant="primary"
                size="lg"
                data-testid="quiz-start-btn"
                onClick={() => startQuiz(mvpQuizQuestions)}
                className="w-full"
              >
                Testə Başla ({config.questionCount} sual) →
              </Button>
            </div>
          </div>
        )}

        {/* ── ACTIVE QUIZ PHASE ── */}
        {phase === 'ACTIVE' && currentQuestion && (
          <div className="max-w-4xl mx-auto space-y-6" data-testid="quiz-active">
            {/* Progress & Stepper Header */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono uppercase text-fire-400 font-semibold">
                    Sual {currentIndex + 1} / {questions.length}
                  </span>
                  <Badge variant="info">{currentQuestion.topicLabelAz}</Badge>
                  <Badge variant={DIFFICULTY_LABELS[currentQuestion.difficulty].variant}>
                    {DIFFICULTY_LABELS[currentQuestion.difficulty].label}
                  </Badge>
                  <Badge variant="muted">{currentQuestion.sourceTag}</Badge>
                </div>

                <span className="text-xs font-mono text-text-muted tabular-nums">
                  Cavablanıb: {answeredCount} / {questions.length}
                </span>
              </div>

              <div className="w-full h-1.5 rounded-full bg-forest-900 overflow-hidden">
                <div
                  className="h-full bg-fire-500 transition-all duration-300"
                  style={{
                    width: `${Math.round(((currentIndex + 1) / questions.length) * 100)}%`,
                  }}
                />
              </div>

              {/* Question Stepper Pills */}
              <div className="flex flex-wrap gap-1.5" aria-label="Sual naviqasiyası">
                {questions.map((q, idx) => {
                  const ans = answers[q.id];
                  const hasAns = typeof ans === 'number';
                  const right = hasAns && ans === q.correctIndex;
                  const isCurr = idx === currentIndex;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => goToQuestion(idx)}
                      className={[
                        'w-7 h-7 rounded-md text-[11px] font-mono border transition-all',
                        isCurr ? 'ring-2 ring-amber-400/80 border-amber-400' : '',
                        hasAns
                          ? right
                            ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                            : 'bg-red-500/20 border-red-500/60 text-red-300'
                          : 'bg-forest-900/60 border-forest-700/60 text-text-muted hover:border-forest-500',
                      ].join(' ')}
                      aria-label={`Sual ${idx + 1}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Question Card */}
            <div className="rounded-hud border border-forest-700/60 bg-forest-950/75 p-5 sm:p-7 space-y-5">
              <h3
                className="text-lg sm:text-xl font-bold text-text-primary leading-snug"
                data-testid="quiz-question-text"
              >
                {currentQuestion.text}
              </h3>

              <div className="space-y-2.5" role="radiogroup" aria-label="Cavab variantları">
                {currentQuestion.options.map((option, idx) => {
                  const isSelected = selectedOption === idx;
                  const isRightOption = idx === currentQuestion.correctIndex;

                  let cardStyle =
                    'bg-forest-900/55 border-forest-700/60 text-text-primary hover:border-fire-500/70 hover:bg-forest-800/70';
                  if (isAnswered) {
                    if (isRightOption) {
                      cardStyle =
                        'bg-emerald-500/15 border-emerald-400/80 text-emerald-100';
                    } else if (isSelected && !isRightOption) {
                      cardStyle =
                        'bg-red-500/15 border-red-400/80 text-red-100';
                    } else {
                      cardStyle =
                        'bg-forest-900/35 border-forest-800/50 text-text-muted opacity-65';
                    }
                  }

                  return (
                    <button
                      key={`${currentQuestion.id}-${idx}`}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => answerQuestion(currentQuestion.id, idx)}
                      data-testid={`quiz-option-${idx}`}
                      className={[
                        'w-full text-left flex items-start gap-3.5 p-3.5 sm:p-4 rounded-hud border transition-all duration-200',
                        'disabled:cursor-default',
                        cardStyle,
                      ].join(' ')}
                    >
                      <span
                        className={[
                          'shrink-0 w-7 h-7 rounded-md flex items-center justify-center text-xs font-mono font-bold border',
                          isAnswered && isRightOption
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                            : isAnswered && isSelected && !isRightOption
                            ? 'bg-red-500/25 border-red-400 text-red-200'
                            : 'bg-forest-950/70 border-forest-700 text-text-secondary',
                        ].join(' ')}
                      >
                        {OPTION_LETTERS[idx] ?? idx + 1}
                      </span>
                      <span className="text-sm sm:text-base leading-relaxed flex-1">
                        {option}
                      </span>
                      {isAnswered && isRightOption && (
                        <span className="shrink-0 text-xs font-mono text-emerald-300 font-semibold">
                          ✓ Doğru
                        </span>
                      )}
                      {isAnswered && isSelected && !isRightOption && (
                        <span className="shrink-0 text-xs font-mono text-red-300 font-semibold">
                          ✗ Səhv
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Educational Feedback Box (shown strictly after answer is submitted) */}
              {isAnswered && (
                <div
                  data-testid="quiz-feedback"
                  className={[
                    'rounded-hud border p-4 space-y-1.5 transition-all duration-300',
                    isCorrect
                      ? 'bg-emerald-950/45 border-emerald-500/50'
                      : 'bg-amber-950/40 border-amber-500/50',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={[
                        'text-xs font-mono uppercase font-bold',
                        isCorrect ? 'text-emerald-300' : 'text-amber-300',
                      ].join(' ')}
                    >
                      {isCorrect
                        ? '✓ Doğru cavab!'
                        : `✗ Yanlış cavab · Doğru variant: ${
                            OPTION_LETTERS[currentQuestion.correctIndex]
                          }`}
                    </span>
                  </div>
                  <p className="text-sm text-text-secondary leading-relaxed">
                    {currentQuestion.explanation}
                  </p>
                </div>
              )}
            </div>

            {/* Bottom Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={currentIndex === 0}
                  onClick={prevQuestion}
                >
                  ← Əvvəlki
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={resetQuiz}
                >
                  Sıfırla
                </Button>
              </div>

              <div className="flex items-center gap-2">
                {answeredCount > 0 && currentIndex < questions.length - 1 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={finishQuiz}
                  >
                    Testi Bitir
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="md"
                  data-testid="quiz-next-btn"
                  disabled={!isAnswered}
                  onClick={nextQuestion}
                >
                  {currentIndex >= questions.length - 1
                    ? 'Nəticələri Gör →'
                    : 'Növbəti Sual →'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ── RESULTS PHASE ── */}
        {phase === 'RESULTS' && results && (
          <div className="max-w-4xl mx-auto space-y-6" data-testid="quiz-results">
            <div
              className={[
                'rounded-hud border p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6',
                results.passed
                  ? 'bg-emerald-950/35 border-emerald-500/50'
                  : 'bg-amber-950/35 border-amber-500/50',
              ].join(' ')}
            >
              <div className="space-y-2">
                <Badge variant={results.passed ? 'safe' : 'warning'}>
                  {results.passed
                    ? 'KEÇİD HƏDDİ AŞILDI'
                    : 'TƏKRAR CƏHD TÖVSİYƏ OLUNUR'}
                </Badge>
                <h3 className="text-2xl sm:text-3xl font-bold text-text-primary">
                  {results.passed
                    ? 'Təbriklər! Bilik yoxlanışını uğurla tamamladınız.'
                    : 'Yaxşı başlanğıc! Mövzuları nəzərdən keçirib yenidən sınayın.'}
                </h3>
                <p className="text-sm text-text-secondary">
                  Keçid həddi: {results.passThresholdPercent}% · Sizin nəticəniz:{' '}
                  <span className="font-mono font-bold text-text-primary">
                    {results.correctCount} / {results.total}
                  </span>
                </p>
              </div>

              <div className="shrink-0 text-center sm:text-right">
                <div
                  className={[
                    'text-4xl sm:text-5xl font-mono font-extrabold tabular-nums',
                    results.passed ? 'text-emerald-300' : 'text-amber-300',
                  ].join(' ')}
                  data-testid="quiz-score-percent"
                >
                  {results.percentage}%
                </div>
                <span className="text-xs font-mono text-text-muted uppercase">
                  Ümumi Bal
                </span>
              </div>
            </div>

            {/* Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-hud border border-forest-700/60 bg-forest-950/60 p-4">
                <span className="text-[11px] font-mono uppercase text-text-muted block">
                  Doğru
                </span>
                <span className="text-2xl font-mono font-bold text-emerald-300">
                  {results.correctCount}
                </span>
              </div>
              <div className="rounded-hud border border-forest-700/60 bg-forest-950/60 p-4">
                <span className="text-[11px] font-mono uppercase text-text-muted block">
                  Yanlış
                </span>
                <span className="text-2xl font-mono font-bold text-red-300">
                  {results.incorrectCount}
                </span>
              </div>
              <div className="rounded-hud border border-forest-700/60 bg-forest-950/60 p-4">
                <span className="text-[11px] font-mono uppercase text-text-muted block">
                  Cavabsız
                </span>
                <span className="text-2xl font-mono font-bold text-amber-300">
                  {results.unansweredCount}
                </span>
              </div>
              <div className="rounded-hud border border-forest-700/60 bg-forest-950/60 p-4">
                <span className="text-[11px] font-mono uppercase text-text-muted block">
                  Cəmi Sual
                </span>
                <span className="text-2xl font-mono font-bold text-text-primary">
                  {results.total}
                </span>
              </div>
            </div>

            {/* Topic Breakdown */}
            <div className="rounded-hud border border-forest-700/60 bg-forest-950/60 p-5 sm:p-6 space-y-4">
              <h4 className="text-xs font-mono uppercase tracking-wider text-text-muted">
                Mövzular Üzrə Nəticə Təhlili
              </h4>
              <div className="space-y-3">
                {results.topicBreakdown.map((topic) => (
                  <div key={topic.section} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-text-primary">
                        {topic.labelAz}
                      </span>
                      <span className="font-mono text-text-secondary tabular-nums">
                        {topic.correct} / {topic.total} ({topic.accuracyPercent}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-forest-900 overflow-hidden">
                      <div
                        className={[
                          'h-full rounded-full transition-all duration-500',
                          topic.accuracyPercent >= 70
                            ? 'bg-emerald-400'
                            : topic.accuracyPercent >= 40
                            ? 'bg-amber-400'
                            : 'bg-red-400',
                        ].join(' ')}
                        style={{ width: `${topic.accuracyPercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="secondary"
                  data-testid="quiz-review-btn"
                  onClick={enterReview}
                >
                  Cavabları Nəzərdən Keçir
                </Button>
                <Button
                  variant="primary"
                  data-testid="quiz-retry-btn"
                  onClick={() => startQuiz(mvpQuizQuestions)}
                >
                  Yenidən Başla →
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  data-testid="quiz-export-btn"
                  onClick={handleExportResults}
                >
                  Nəticəni Yüklə (.txt)
                </Button>
              </div>
              <Button variant="ghost" onClick={handleReturnToLearning}>
                Tədris Bölmələrinə Qayıt ↑
              </Button>
            </div>
          </div>
        )}

        {/* ── REVIEW PHASE ── */}
        {phase === 'REVIEW' && (
          <div className="max-w-4xl mx-auto space-y-5" data-testid="quiz-review">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-mono uppercase text-fire-400 block">
                  Cavabların Təhlili
                </span>
                <h3 className="text-xl font-bold text-text-primary">
                  Bütün Suallar və İzahlar ({questions.length})
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={exitReview}>
                  ← Nəticələrə Qayıt
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => startQuiz(mvpQuizQuestions)}
                >
                  Yenidən Başla
                </Button>
              </div>
            </div>

            <div className="space-y-4">
              {questions.map((q, idx) => {
                const chosen = answers[q.id];
                const hasChosen = typeof chosen === 'number';
                const right = hasChosen && chosen === q.correctIndex;
                return (
                  <div
                    key={q.id}
                    className="rounded-hud border border-forest-700/60 bg-forest-950/70 p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-mono text-text-muted">
                        Sual {idx + 1} · {q.topicLabelAz}
                      </span>
                      <Badge variant={right ? 'safe' : hasChosen ? 'fire' : 'warning'}>
                        {right ? 'Doğru' : hasChosen ? 'Yanlış' : 'Cavabsız'}
                      </Badge>
                    </div>
                    <p className="text-base font-semibold text-text-primary">
                      {q.text}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="rounded-md border border-emerald-500/40 bg-emerald-950/30 p-2.5 text-emerald-200">
                        <span className="font-mono uppercase block text-[10px] text-emerald-400 mb-0.5">
                          Doğru Cavab ({OPTION_LETTERS[q.correctIndex]})
                        </span>
                        {q.options[q.correctIndex]}
                      </div>
                      <div
                        className={[
                          'rounded-md border p-2.5',
                          right
                            ? 'border-emerald-500/30 bg-forest-900/40 text-text-secondary'
                            : 'border-red-500/40 bg-red-950/25 text-red-200',
                        ].join(' ')}
                      >
                        <span className="font-mono uppercase block text-[10px] opacity-80 mb-0.5">
                          Sizin Seçiminiz
                        </span>
                        {hasChosen
                          ? `${OPTION_LETTERS[chosen]}: ${q.options[chosen]}`
                          : 'Cavab verilməyib'}
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-text-secondary leading-relaxed border-t border-forest-800/70 pt-2.5">
                      {q.explanation}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </SectionContainer>
  );
};

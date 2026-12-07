import type { QuizQuestion } from '@/types';

export interface QuizConfig {
  questionCount: number;
  passThresholdPercent: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  seed?: number;
}

export const DEFAULT_QUIZ_CONFIG: QuizConfig = {
  questionCount: 10,
  passThresholdPercent: 70,
  shuffleQuestions: true,
  shuffleOptions: true,
};

export interface PreparedQuizQuestion extends QuizQuestion {
  topicLabelAz: string;
}

export interface TopicBreakdownItem {
  section: string;
  labelAz: string;
  total: number;
  correct: number;
  accuracyPercent: number;
}

export interface QuizResultsSummary {
  total: number;
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  percentage: number;
  passed: boolean;
  passThresholdPercent: number;
  topicBreakdown: TopicBreakdownItem[];
}

const SECTION_TOPIC_LABELS: Record<string, string> = {
  'Section B': 'Yanğın Elmi',
  'Section C': 'Yanğın Növləri',
  'Section D': 'Yayılma Amilləri',
  'Section I': 'Mülki Müdafiə İdarəetməsi',
  'Section J': 'Mülki Mühafizə və Təxliyə',
  'Simulation': '3D Simulyasiya və Taktika',
};

export function getTopicLabelAz(section: string): string {
  return SECTION_TOPIC_LABELS[section] ?? section;
}

/**
 * Deterministic PRNG when seed is provided (useful for unit tests); falls back to Math.random.
 */
function createRng(seed?: number): () => number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return () => Math.random();
  }
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function shuffleArray<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Prepares a quiz session: optionally shuffles questions, slices to requested count,
 * and shuffles options while preserving exact correctIndex mapping.
 */
export function prepareQuizSession(
  bank: readonly QuizQuestion[],
  partialConfig?: Partial<QuizConfig>
): PreparedQuizQuestion[] {
  const cfg: QuizConfig = { ...DEFAULT_QUIZ_CONFIG, ...partialConfig };
  const rng = createRng(cfg.seed);

  const orderedBank = cfg.shuffleQuestions ? shuffleArray(bank, rng) : [...bank];
  const clampedCount = Math.max(1, Math.min(orderedBank.length, Math.floor(cfg.questionCount)));
  const selected = orderedBank.slice(0, clampedCount);

  return selected.map((q) => {
    const topicLabelAz = getTopicLabelAz(q.section);
    if (!cfg.shuffleOptions || q.options.length <= 1) {
      return {
        ...q,
        options: [...q.options] as QuizQuestion['options'],
        topicLabelAz,
      };
    }

    const indexed = q.options.map((text, idx) => ({
      text,
      isCorrect: idx === q.correctIndex,
    }));
    const shuffled = shuffleArray(indexed, rng);
    const newCorrectIndex = shuffled.findIndex((item) => item.isCorrect);

    return {
      ...q,
      options: shuffled.map((item) => item.text) as QuizQuestion['options'],
      correctIndex: newCorrectIndex >= 0 ? newCorrectIndex : 0,
      topicLabelAz,
    };
  });
}

/**
 * Guards against invalid option indices or out-of-bounds submissions.
 */
export function isValidOptionIndex(
  question: Pick<QuizQuestion, 'options'> | undefined,
  selectedIndex: number
): boolean {
  if (!question) return false;
  return (
    Number.isInteger(selectedIndex) &&
    selectedIndex >= 0 &&
    selectedIndex < question.options.length
  );
}

/**
 * Computes final score, percentage, pass/fail status, and per-topic breakdown.
 */
export function calculateQuizResults(
  questions: readonly PreparedQuizQuestion[],
  answers: Readonly<Record<number, number>>,
  passThresholdPercent = 70
): QuizResultsSummary {
  const total = questions.length;
  let answeredCount = 0;
  let correctCount = 0;
  let incorrectCount = 0;

  const topicMap = new Map<string, { labelAz: string; total: number; correct: number }>();

  for (const q of questions) {
    const existing = topicMap.get(q.section) ?? {
      labelAz: q.topicLabelAz || getTopicLabelAz(q.section),
      total: 0,
      correct: 0,
    };
    existing.total += 1;

    const chosen = answers[q.id];
    if (typeof chosen === 'number' && isValidOptionIndex(q, chosen)) {
      answeredCount += 1;
      if (chosen === q.correctIndex) {
        correctCount += 1;
        existing.correct += 1;
      } else {
        incorrectCount += 1;
      }
    }

    topicMap.set(q.section, existing);
  }

  const unansweredCount = Math.max(0, total - answeredCount);
  const percentage = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  const passed = total > 0 && percentage >= passThresholdPercent;

  const topicBreakdown: TopicBreakdownItem[] = Array.from(topicMap.entries()).map(
    ([section, stat]) => ({
      section,
      labelAz: stat.labelAz,
      total: stat.total,
      correct: stat.correct,
      accuracyPercent: stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0,
    })
  );

  return {
    total,
    answeredCount,
    correctCount,
    incorrectCount,
    unansweredCount,
    percentage,
    passed,
    passThresholdPercent,
    topicBreakdown,
  };
}

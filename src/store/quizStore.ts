import { create } from 'zustand';
import type { QuizState, QuizQuestion } from '@/types';
import {
  calculateQuizResults,
  DEFAULT_QUIZ_CONFIG,
  isValidOptionIndex,
  prepareQuizSession,
  type PreparedQuizQuestion,
  type QuizConfig,
  type QuizResultsSummary,
} from '@/lib/quizEngine';

export type QuizPhase = 'INTRO' | 'ACTIVE' | 'RESULTS' | 'REVIEW';

interface QuizStore extends QuizState {
  phase: QuizPhase;
  config: QuizConfig;
  questions: PreparedQuizQuestion[];
  results: QuizResultsSummary | null;

  startQuiz: (bank: readonly QuizQuestion[], partialConfig?: Partial<QuizConfig>) => void;
  updateConfig: (partialConfig: Partial<QuizConfig>) => void;
  loadQuestions: (questions: QuizQuestion[]) => void;
  answerQuestion: (questionId: number, selectedIndex: number) => void;
  nextQuestion: () => void;
  prevQuestion: () => void;
  goToQuestion: (index: number) => void;
  finishQuiz: () => void;
  enterReview: () => void;
  exitReview: () => void;
  resetQuiz: () => void;
  computeScore: () => number;
}

export const useQuizStore = create<QuizStore>((set, get) => ({
  phase: 'INTRO',
  config: { ...DEFAULT_QUIZ_CONFIG },
  questions: [],
  currentIndex: 0,
  answers: {},
  isComplete: false,
  score: 0,
  results: null,

  updateConfig: (partialConfig) =>
    set((state) => ({
      config: { ...state.config, ...partialConfig },
    })),

  startQuiz: (bank, partialConfig) => {
    const mergedConfig: QuizConfig = { ...get().config, ...partialConfig };
    const prepared = prepareQuizSession(bank, mergedConfig);
    set({
      phase: 'ACTIVE',
      config: mergedConfig,
      questions: prepared,
      currentIndex: 0,
      answers: {},
      isComplete: false,
      score: 0,
      results: null,
    });
  },

  loadQuestions: (questions) =>
    set({
      phase: 'ACTIVE',
      questions: prepareQuizSession(questions, {
        questionCount: questions.length,
        shuffleQuestions: false,
        shuffleOptions: false,
      }),
      currentIndex: 0,
      answers: {},
      isComplete: false,
      score: 0,
      results: null,
    }),

  answerQuestion: (questionId, selectedIndex) =>
    set((state) => {
      if (state.phase !== 'ACTIVE' || state.isComplete) {
        return state;
      }
      // Prevent duplicate submissions / changing locked answer for a question
      if (Object.prototype.hasOwnProperty.call(state.answers, questionId)) {
        return state;
      }
      const q = state.questions.find((item) => item.id === questionId);
      if (!isValidOptionIndex(q, selectedIndex)) {
        return state;
      }

      const nextAnswers = { ...state.answers, [questionId]: selectedIndex };
      const score = state.questions.reduce(
        (acc, item) => (nextAnswers[item.id] === item.correctIndex ? acc + 1 : acc),
        0
      );

      return {
        answers: nextAnswers,
        score,
      };
    }),

  nextQuestion: () =>
    set((state) => {
      if (state.phase !== 'ACTIVE' || state.questions.length === 0 || state.isComplete) {
        return state;
      }
      const lastIndex = state.questions.length - 1;
      if (state.currentIndex >= lastIndex) {
        const results = calculateQuizResults(
          state.questions,
          state.answers,
          state.config.passThresholdPercent
        );
        return {
          phase: 'RESULTS',
          isComplete: true,
          score: results.correctCount,
          results,
        };
      }
      return { currentIndex: state.currentIndex + 1 };
    }),

  prevQuestion: () =>
    set((state) => {
      if (state.phase !== 'ACTIVE' || state.currentIndex <= 0) {
        return state;
      }
      return { currentIndex: state.currentIndex - 1 };
    }),

  goToQuestion: (index) =>
    set((state) => {
      if (state.phase !== 'ACTIVE' && state.phase !== 'REVIEW') return state;
      if (state.questions.length === 0) return state;
      const clamped = Math.max(0, Math.min(state.questions.length - 1, Math.floor(index)));
      return { currentIndex: clamped };
    }),

  finishQuiz: () =>
    set((state) => {
      if (state.questions.length === 0) return state;
      const results = calculateQuizResults(
        state.questions,
        state.answers,
        state.config.passThresholdPercent
      );
      return {
        phase: 'RESULTS',
        isComplete: true,
        score: results.correctCount,
        results,
      };
    }),

  enterReview: () =>
    set((state) => {
      if (!state.isComplete && state.phase !== 'RESULTS') return state;
      return { phase: 'REVIEW', currentIndex: 0 };
    }),

  exitReview: () =>
    set((state) => {
      if (state.phase !== 'REVIEW') return state;
      return { phase: 'RESULTS' };
    }),

  resetQuiz: () =>
    set({
      phase: 'INTRO',
      questions: [],
      currentIndex: 0,
      answers: {},
      isComplete: false,
      score: 0,
      results: null,
    }),

  computeScore: () => {
    const { questions, answers } = get();
    const score = questions.reduce((acc, q) => {
      return answers[q.id] === q.correctIndex ? acc + 1 : acc;
    }, 0);
    set({ score });
    return score;
  },
}));

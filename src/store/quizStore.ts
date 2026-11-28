import { create } from 'zustand';
import type { QuizState, QuizQuestion } from '@/types';

// ─── Store Interface ──────────────────────────────────────────
interface QuizStore extends QuizState {
  loadQuestions: (questions: QuizQuestion[]) => void;
  answerQuestion: (questionId: number, selectedIndex: number) => void;
  nextQuestion: () => void;
  resetQuiz: () => void;
  computeScore: () => number;
}

// ─── Store ────────────────────────────────────────────────────
export const useQuizStore = create<QuizStore>((set, get) => ({
  // Initial state
  questions: [],
  currentIndex: 0,
  answers: {},
  isComplete: false,
  score: 0,

  loadQuestions: (questions) =>
    set({
      questions,
      currentIndex: 0,
      answers: {},
      isComplete: false,
      score: 0,
    }),

  answerQuestion: (questionId, selectedIndex) =>
    set((state) => ({
      answers: { ...state.answers, [questionId]: selectedIndex },
    })),

  nextQuestion: () =>
    set((state) => {
      if (state.questions.length === 0 || state.isComplete) {
        return state;
      }

      const lastIndex = state.questions.length - 1;
      const nextRaw = state.currentIndex + 1;
      const isComplete = nextRaw >= state.questions.length;
      const clampedIndex = Math.min(nextRaw, lastIndex);

      const score = isComplete
        ? state.questions.reduce((acc, q) => {
            return state.answers[q.id] === q.correctIndex ? acc + 1 : acc;
          }, 0)
        : state.score;

      return { currentIndex: clampedIndex, isComplete, score };
    }),

  resetQuiz: () =>
    set({
      currentIndex: 0,
      answers: {},
      isComplete: false,
      score: 0,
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

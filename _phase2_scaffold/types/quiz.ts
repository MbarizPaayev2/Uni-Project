// ============================================================
// QUIZ TYPES
// Civil Defense: Meşə Yanğınları İnteraktiv Simulyasiya
// ============================================================

export type SourceTag =
  | 'BOTH-SOURCES'
  | 'DOCX-BASED'
  | 'PPTX-BASED'
  | 'RESEARCH-ENRICHED'
  | 'SUPPLEMENTARY';

export type QuizDifficulty = 'basic' | 'understanding' | 'applied' | 'scenario';

export interface QuizQuestion {
  id: number;
  text: string;             // Azerbaijani question text
  options: string[];        // A, B, C, D — Azerbaijani
  correctIndex: number;     // 0-based
  explanation: string;      // Azerbaijani explanation
  sourceTag: SourceTag;
  section: string;          // e.g. "Section J"
  difficulty: QuizDifficulty;
}

export type AnswerStatus = 'unanswered' | 'correct' | 'incorrect';

export interface QuizState {
  questions: QuizQuestion[];
  currentQuestionIndex: number;
  answers: Record<number, number | null>; // questionId → selectedIndex
  answerStatuses: Record<number, AnswerStatus>;
  isComplete: boolean;
  score: number;
  totalQuestions: number;
  isMvpMode: boolean; // true = 10 questions, false = 20 questions
}

export interface QuizActions {
  initQuiz: (questions: QuizQuestion[], mvpMode?: boolean) => void;
  submitAnswer: (questionId: number, selectedIndex: number) => void;
  nextQuestion: () => void;
  resetQuiz: () => void;
}

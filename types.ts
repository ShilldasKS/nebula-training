
export enum OnboardingPhase {
  HOME = 'home',
  LOGIN = 'login',
  WELCOME = 'welcome',
  ROLE_SELECTION = 'role_selection',
  LEARNING = 'learning',
  LEARNING_COMPLETED = 'learning_completed',
  QUIZ = 'quiz',
  RESULT = 'result'
}

export enum UserRole {
  DEVELOPER = 'Developer',
  SALES_HR = 'Sales/HR',
  UNASSIGNED = 'Unassigned'
}

export interface QuizQuestion {
  q: string;
  options: string[];
  correct: string;
  currentScore?: number;
}

export interface OnboardingState {
  email: string;
  role: UserRole;
  currentPhase: OnboardingPhase;
  topics: string[];
  topicIndex: number;
  score: number;
  quizQuestions: QuizQuestion[];
  currentQuizIndex: number;
  isReturningUser?: boolean;
  finalPercentage?: number;
  selectedAnswer?: string;
  currentScorePercentage?: number;
  congratsMessage?: string;
}

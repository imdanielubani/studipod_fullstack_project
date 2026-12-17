import type { StepId } from './onboarding.constants';

// Stored answers and the progress view (webapp src/features/onboarding/api/contract.ts).

export interface LocationAnswer {
  readonly countries: readonly string[];
  readonly homeCountry: string;
  readonly regionId: string;
  readonly timezone: string;
}

export interface ProfessionAnswer {
  readonly professionId: string | null;
  readonly educationLevelId: string | null;
  /**
   * Settings › Profile "About you": plain text, shown on the candidate's Find partners
   * profile. Absent when never written (or cleared). The onboarding step leaves it out, which
   * keeps the saved text.
   */
  readonly about?: string;
}

export interface ExamChoice {
  readonly examId: string;
  readonly month: string | null;
  /**
   * Subjects and weak areas of an exam after the first, set in My exams. The first (primary)
   * exam's are the `subjects` answer, so onboarding step 5 and My exams show the same lists.
   */
  readonly subjects?: readonly string[];
  readonly weakAreas?: readonly string[];
}

export interface ExamAnswer {
  readonly exams: readonly ExamChoice[];
  readonly requestedExams?: readonly string[];
}

export interface SubjectsAnswer {
  readonly subjects: readonly string[];
  readonly weakAreas: readonly string[];
}

export interface StudyStyleAnswer {
  readonly languages: readonly string[];
  /** Whole minutes, 5 to 180 (30, 45, 60 and 90 are the presets). */
  readonly sessionMinutes: number;
  readonly partnerLevel: 'similar' | 'any';
}

export interface ExamDay {
  readonly date: string;
  readonly slot: 'morning' | 'afternoon' | 'evening';
  readonly start: string;
  readonly end: string;
}

export interface ExamDaysAnswer {
  readonly days: readonly ExamDay[];
}

export interface VisibilityAnswer {
  readonly visibility: 'same-exam' | 'everyone' | 'invite-only';
  readonly showProfession: boolean;
  readonly showEducationLevel: boolean;
  readonly showExamDate: boolean;
  /**
   * Settings › Privacy: "When you're usually free" on the profile (the study days). Absent
   * in answers saved before it existed, which reads as true.
   */
  readonly showAvailability?: boolean;
  /**
   * Settings › Privacy: "Use my activity to improve matching". Absent in answers saved
   * before it existed, which reads as true.
   */
  readonly useActivity?: boolean;
}

export interface OnboardingAnswers {
  readonly location?: LocationAnswer;
  readonly profession?: ProfessionAnswer;
  readonly exam?: ExamAnswer;
  readonly subjects?: SubjectsAnswer;
  readonly 'study-style'?: StudyStyleAnswer;
  readonly 'exam-days'?: ExamDaysAnswer;
  readonly visibility?: VisibilityAnswer;
}

export type AnswerStep = keyof OnboardingAnswers;

export interface OnboardingProgressView {
  readonly currentStep: StepId;
  readonly completedSteps: readonly StepId[];
  readonly summaries: Partial<Record<StepId, string>>;
  readonly completion: number;
  readonly answers: OnboardingAnswers;
  readonly isFinished: boolean;
  readonly hasPhoto: boolean;
  /** The public link of the candidate's own photo (512 px WebP); null without one. */
  readonly photoUrl: string | null;
}

export interface PartnerMatchView {
  readonly id: string;
  readonly displayName: string;
  readonly profession: string;
  readonly city: string;
  readonly availability: string;
  readonly matchPercent: number;
  /** Exact: they prepare for one of the candidate's exams. Category: an exam in the same category. */
  readonly matchKind: 'exact' | 'category';
  /** Their exam the match is on. */
  readonly examName: string;
  /** The category (Exam directory) of that exam, or null when it has none. */
  readonly categoryName: string | null;
  /**
   * Every exam both prepare for, the candidate's primary (onboarding) exam first and marked
   * `primary`; empty for a related match.
   */
  readonly sharedExams: readonly { id: string; name: string; primary: boolean }[];
  readonly sharedCount: number;
  readonly photoUrl: string | null;
}

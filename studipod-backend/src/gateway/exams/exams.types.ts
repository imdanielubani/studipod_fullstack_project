// Responses of the Exam directory and My exams routes
// (webapp src/features/examinations/api/contract.ts).

export interface ExamCategoryView {
  readonly id: string;
  readonly label: string;
}

export interface ExamCountryView {
  readonly code: string;
  readonly name: string;
}

/** What the directory's filters offer, and where they start for this candidate. */
export interface ExamFiltersView {
  readonly categories: readonly ExamCategoryView[];
  /** Countries that have at least one listed exam, by name. */
  readonly countries: readonly ExamCountryView[];
  /** The category of the candidate's profession; null when they have none. */
  readonly defaultCategory: string | null;
  /** Where the candidate lives: sent with exam requests when no country filter is chosen. */
  readonly homeCountry: string | null;
}

/** One exam in the directory grid. */
export interface DirectoryExamView {
  readonly id: string;
  readonly name: string;
  readonly countryCode: string;
  readonly countryName: string;
  readonly categoryId: string | null;
  readonly categoryName: string | null;
  readonly organisation: string;
  readonly summary: string;
  /** Candidates preparing for it on StudiPod. */
  readonly preparing: number;
  readonly isInMyExams: boolean;
}

/** An exam the candidate is preparing for. */
export interface MyExamView {
  readonly id: string;
  readonly name: string;
  readonly countryCode: string;
  readonly countryName: string;
  readonly categoryId: string | null;
  readonly categoryName: string | null;
  readonly organisation: string;
  /** The first exam is the main one. */
  readonly isPrimary: boolean;
  /** False once StudiPod has hidden it: it stays in My exams but can't be added again. */
  readonly isListed: boolean;
  /** The month chosen in onboarding ("2027-09"); null when not given. */
  readonly examMonth: string | null;
  /** The main exam only: the days the candidate sits it (onboarding step 7), ascending. */
  readonly examDays: readonly string[];
  readonly subjects: readonly string[];
  readonly weakAreas: readonly string[];
}

/** An exam's directory page. */
export interface DirectoryExamDetailView extends DirectoryExamView {
  readonly about: string;
  readonly covers: readonly string[];
  /** 1-12, ascending; all twelve means all year; empty when not stated. */
  readonly usualMonths: readonly number[];
  /** Of those preparing, how many are in or near the candidate's timezone; null without one. */
  readonly inTimezone: number | null;
  /** The candidate's own plan for it, when it is in My exams. */
  readonly myExam: MyExamView | null;
}

/**
 * Exam directory and My exams (studipod-backend `src/gateway/exams`, Swagger tags "Exam
 * directory" and "My exams"). Every route needs the candidate access token. My exams is the
 * candidate's onboarding exam answer: the first exam is the main one.
 */

export const EXAMS_ERROR_CODES = {
  /** No backend is configured for this build. */
  unavailable: 'EXAMS_UNAVAILABLE',
  /** Not listed (directory), or not in the candidate's exams (My exams). */
  notFound: 'NOT_FOUND',
  /** Already preparing for MAX_MY_EXAMS exams. */
  limit: 'MY_EXAMS_LIMIT',
  /** The only exam can't be removed. */
  lastExam: 'MY_EXAMS_LAST_EXAM',
} as const;

/** Most exams a candidate can prepare for at once (backend MAX_MY_EXAMS). */
export const MAX_MY_EXAMS = 1000;
/** Longest search the directory accepts. */
export const MAX_QUERY_LENGTH = 100;

export type ExamCategory = { id: string; label: string };
export type ExamCountry = { code: string; name: string };

/** What the directory's filters offer, and where they start for this candidate. */
export type ExamFilters = {
  categories: readonly ExamCategory[];
  /** Countries with at least one listed exam, by name. */
  countries: readonly ExamCountry[];
  /** The category of the candidate's profession; null when they have none. */
  defaultCategory: string | null;
  /** Sent with exam requests when no country filter is chosen. */
  homeCountry: string | null;
};

/** An exam the candidate is preparing for. */
export type MyExam = {
  id: string;
  name: string;
  countryCode: string;
  countryName: string;
  categoryId: string | null;
  categoryName: string | null;
  organisation: string;
  /** The first exam is the main one. */
  isPrimary: boolean;
  /** False once StudiPod hid it: it stays in My exams but can't be added again. */
  isListed: boolean;
  /** The month chosen in onboarding ("2027-09"), or null. */
  examMonth: string | null;
  /** Main exam only: the days the candidate sits it, ascending ISO dates. */
  examDays: readonly string[];
  subjects: readonly string[];
  weakAreas: readonly string[];
};

/** One exam in the directory grid. */
export type DirectoryExam = {
  id: string;
  name: string;
  countryCode: string;
  countryName: string;
  categoryId: string | null;
  categoryName: string | null;
  /** The body that sets it; may be empty. */
  organisation: string;
  /** One line for the card; may be empty. */
  summary: string;
  /** Candidates preparing for it on StudiPod. */
  preparing: number;
  isInMyExams: boolean;
};

/** An exam's directory page. */
export type DirectoryExamDetail = DirectoryExam & {
  about: string;
  covers: readonly string[];
  /** 1-12 ascending; all twelve is all year; empty when not stated. */
  usualMonths: readonly number[];
  /** Of those preparing, how many are near the candidate's time zone; null without one. */
  inTimezone: number | null;
  /** The candidate's own plan for it, when it is in My exams. */
  myExam: MyExam | null;
};

export type DirectoryQuery = {
  q?: string;
  /** A category id; left out: every category. */
  category?: string;
  /** A country code; left out: every country. */
  country?: string;
};

export type SubjectsInput = { subjects: readonly string[]; weakAreas: readonly string[] };

export type ExamRequestInput = {
  country: string;
  name: string;
  details: string;
  /** The category it is asked under; left out: the candidate's profession's. */
  category?: string;
};

/** Exam directory and My exams operations. Implemented over HTTP, or by the dev mock. */
export interface ExamsApi {
  getFilters(): Promise<ExamFilters>;
  listDirectory(query: DirectoryQuery): Promise<DirectoryExam[]>;
  /** Null when the exam isn't listed. */
  getDirectoryExam(id: string): Promise<DirectoryExamDetail | null>;
  listMyExams(): Promise<MyExam[]>;
  /** My exams afterwards. Adding one already there changes nothing. */
  addMyExam(examId: string): Promise<MyExam[]>;
  /** My exams afterwards. */
  removeMyExam(examId: string): Promise<MyExam[]>;
  saveSubjects(examId: string, input: SubjectsInput): Promise<MyExam>;
  requestExam(input: ExamRequestInput): Promise<void>;
}

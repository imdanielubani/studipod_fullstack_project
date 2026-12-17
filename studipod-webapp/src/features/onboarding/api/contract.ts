import type { StepId } from '../lib/steps';

/**
 * Candidate onboarding contract (design 11 · Onboarding & Profile Setup). Served by
 * studipod-backend under `/onboarding` and `/catalogue` (Swagger tags "Candidate onboarding"
 * and "Catalogue"); see http-onboarding-api.ts and
 * docs/api-integration/candidate-onboarding-requirements.md.
 */

export const ONBOARDING_ERROR_CODES = {
  /** No onboarding backend is configured for this build. */
  unavailable: 'ONBOARDING_UNAVAILABLE',
  /** A required answer is missing or not in the catalogue. */
  invalidAnswer: 'ONBOARDING_INVALID_ANSWER',
  photoTooLarge: 'PHOTO_TOO_LARGE',
  photoUnsupported: 'PHOTO_UNSUPPORTED_TYPE',
} as const;

// ---------------------------------------------------------------------------------------
// Catalogue (kept up to date by StudiPod; never free text except through "Request it").

/** ISO 3166-1 alpha-2, upper case ("GB", "US"). */
export type CountryCode = string;

export type Country = {
  code: CountryCode;
  name: string;
  /** Short name used where space is tight ("UK", "US"). */
  shortName: string;
};

export type Region = {
  id: string;
  name: string;
  /** IANA zones used in this region. More than one means the candidate picks (Florida). */
  timezones: readonly RegionTimezone[];
};

export type RegionTimezone = {
  /** IANA name, e.g. "America/New_York". */
  id: string;
  /** "Eastern time", "Central time (Panhandle)". */
  name: string;
};

export type RegionCatalogue = {
  /** "Region" in most countries, "State" in the United States. */
  kind: 'region' | 'state';
  regions: readonly Region[];
};

export type CatalogueItem = {
  id: string;
  label: string;
  /** Group ("Health") or hint ("GCSE, WASSCE or equivalent"). */
  meta?: string;
  /** Shorter label for small screens and summaries ("Postgraduate"). */
  shortLabel?: string;
};

export type Exam = {
  id: string;
  name: string;
  country: CountryCode;
};

export type Language = { code: string; name: string };

// ---------------------------------------------------------------------------------------
// Answers, one per step. Every step is saved when the candidate presses Continue.

export type LocationAnswer = {
  countries: readonly CountryCode[];
  /** The country the candidate lives in: required when more than one is chosen. */
  homeCountry: CountryCode;
  regionId: string;
  /** IANA timezone, set from the region (or picked when the region has several). */
  timezone: string;
};

/** A profession group, chosen before the profession on step 3 ("Medical", "Tech"). */
export type ProfessionCategory = {
  id: string;
  label: string;
};

/** One profession with the category it belongs to (restores a saved answer). */
export type Profession = {
  id: string;
  label: string;
  categoryId: string;
};

/** Settings › Profile "About you": plain text, trimmed, no HTML (checked by the API too). */
export const ABOUT_MAX = 300;

export type ProfessionAnswer = {
  professionId: string | null;
  educationLevelId: string | null;
  /**
   * Settings › Profile "About you", shown on the candidate's Find partners profile. The
   * onboarding step leaves it out, which keeps the saved text; null or empty clears it.
   */
  about?: string | null;
};

/**
 * Onboarding takes one exam, the main one; more are added in My exams (up to 1000). Exams
 * asked for through "Request it" have their own limit.
 */
export const MAX_ONBOARDING_EXAMS = 1;
export const MAX_REQUESTED_EXAMS = 5;

export type ExamChoice = {
  examId: string;
  /** "2027-09"; optional. */
  month: string | null;
};

export type ExamAnswer = {
  /**
   * The main exam: onboarding sends one (MAX_ONBOARDING_EXAMS). Progress may list more, the
   * main one first: exams added in My exams, which the backend keeps when the step is saved
   * again. May be empty only when the candidate has requested an exam that isn't listed yet.
   */
  exams: readonly ExamChoice[];
  /** Names of exams the candidate asked StudiPod to add (from "Request an exam"), at most 5. */
  requestedExams?: readonly string[];
};

export type SubjectsAnswer = {
  subjects: readonly string[];
  weakAreas: readonly string[];
};

/** The preset lengths; any whole number of minutes in the custom range is also allowed. */
export const SESSION_LENGTHS = [30, 45, 60, 90] as const;
export const CUSTOM_SESSION_RANGE = { min: 5, max: 180 } as const;
/** Whole minutes, 5 to 180. */
export type SessionLength = number;

export const PARTNER_LEVELS = ['similar', 'any'] as const;
export type PartnerLevel = (typeof PARTNER_LEVELS)[number];

export type StudyStyleAnswer = {
  /** Language codes, first is the main language. */
  languages: readonly string[];
  sessionMinutes: SessionLength;
  partnerLevel: PartnerLevel;
};

/** Part of the day; the candidate sets their own start and end inside it. */
export const DAY_SLOTS = ['morning', 'afternoon', 'evening'] as const;
export type DaySlot = (typeof DAY_SLOTS)[number];

export type ExamDay = {
  /** ISO date, "2027-09-15". */
  date: string;
  slot: DaySlot;
  /** "13:30", within the slot's part of the day. */
  start: string;
  end: string;
};

export type ExamDaysAnswer = {
  /** Sorted by date. No upper limit in the design. */
  days: readonly ExamDay[];
};

export const VISIBILITY_OPTIONS = ['same-exam', 'everyone', 'invite-only'] as const;
export type Visibility = (typeof VISIBILITY_OPTIONS)[number];

export type VisibilityAnswer = {
  visibility: Visibility;
  showProfession: boolean;
  showEducationLevel: boolean;
  showExamDate: boolean;
  /**
   * Settings › Privacy only: "When you're usually free" (the study days) on the profile. Left
   * out, the saved choice stays (true when never saved).
   */
  showAvailability?: boolean;
  /** Settings › Privacy only: "Use my activity to improve matching". Same rule. */
  useActivity?: boolean;
};

export type OnboardingAnswers = {
  location?: LocationAnswer;
  profession?: ProfessionAnswer;
  exam?: ExamAnswer;
  subjects?: SubjectsAnswer;
  'study-style'?: StudyStyleAnswer;
  'exam-days'?: ExamDaysAnswer;
  visibility?: VisibilityAnswer;
};

export type AnswerFor<S extends StepId> = S extends keyof OnboardingAnswers
  ? NonNullable<OnboardingAnswers[S]>
  : Record<string, never>;

// ---------------------------------------------------------------------------------------
// Progress

export type OnboardingProgress = {
  /** Where "Continue where I left off" goes: the first step not yet done. */
  currentStep: StepId;
  /** Steps saved or skipped. */
  completedSteps: readonly StepId[];
  /** Server-formatted summary per saved step, e.g. "United Kingdom · London". */
  summaries: Partial<Record<StepId, string>>;
  /** Profile completion, 0–100 (weighted by the backend). */
  completion: number;
  answers: OnboardingAnswers;
  /** The candidate finished onboarding (they may still add a photo). */
  isFinished: boolean;
  hasPhoto: boolean;
  /** The candidate's own photo (512 px WebP), for the app shell and Settings; null without one. */
  photoUrl?: string | null;
};

export type PartnerMatch = {
  id: string;
  /** "Chidi Okafor" */
  displayName: string;
  /** "Medical doctor" */
  profession: string;
  /** "Leeds" */
  city: string;
  /** "free Tue & Thu evenings" */
  availability: string;
  /** 0–100. */
  matchPercent: number;
  photoUrl: string | null;
  /** On the same exam, or on a related one (same Exam directory category). */
  matchKind: 'exact' | 'category';
  /** Their exam ("Primary FRCA"); empty from an older API. */
  examName: string;
  /** Their exam's category ("Anaesthetics"); null when it has none. */
  categoryName: string | null;
  /**
   * Every exam you both prepare for, your primary (onboarding) exam first; empty for a
   * related match and from an older API.
   */
  sharedExams: { id: string; name: string; primary: boolean }[];
};

// ---------------------------------------------------------------------------------------

export type OnboardingApi = {
  getProgress(): Promise<OnboardingProgress>;
  saveStep<S extends StepId>(step: S, answer: AnswerFor<S>): Promise<OnboardingProgress>;
  skipStep(step: StepId): Promise<OnboardingProgress>;
  /** "Start again": clears every answer. */
  restart(): Promise<OnboardingProgress>;
  /** Marks onboarding finished and returns suggested partners (may be empty). */
  finish(): Promise<{ progress: OnboardingProgress; matches: readonly PartnerMatch[] }>;
  /** The Home welcome and tour were skipped or finished: no device shows them again. */
  markHomeIntroSeen(): Promise<void>;

  listCountries(): Promise<readonly Country[]>;
  listRegions(country: CountryCode): Promise<RegionCatalogue>;
  /** Categories in order; each has at least one profession to choose. */
  listProfessionCategories(): Promise<readonly ProfessionCategory[]>;
  /**
   * Without a category: popular professions when `query` is empty, otherwise a search of the
   * full list. With one: every profession in it (popular first), or a search within it.
   */
  searchProfessions(query: string, categoryId?: string): Promise<readonly CatalogueItem[]>;
  /** One profession with its category, or null when it isn't in the catalogue. */
  getProfession(id: string): Promise<Profession | null>;
  requestProfession(input: { name: string }): Promise<void>;
  listEducationLevels(): Promise<readonly CatalogueItem[]>;
  listExams(countries: readonly CountryCode[]): Promise<readonly Exam[]>;
  requestExam(input: { country: CountryCode; name: string; details: string }): Promise<void>;
  listLanguages(): Promise<readonly Language[]>;

  uploadPhoto(file: File): Promise<OnboardingProgress>;
  /** Settings › Profile photo › Remove: back to initials everywhere. */
  removePhoto(): Promise<OnboardingProgress>;
};

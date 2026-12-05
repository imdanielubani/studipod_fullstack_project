/** The eight tracked onboarding steps, in order (webapp src/features/onboarding/lib/steps.ts). */
export const STEP_IDS = [
  'welcome',
  'location',
  'profession',
  'exam',
  'subjects',
  'study-style',
  'exam-days',
  'visibility',
] as const;
export type StepId = (typeof STEP_IDS)[number];

/** Steps that must be answered: they cannot be skipped and Finish needs them. */
export const REQUIRED_STEPS: readonly StepId[] = ['location', 'exam'];

/** Profile completion: answered steps add these, a photo adds the rest (design: 90% → 100%). */
export const COMPLETION_WEIGHTS: Readonly<Record<StepId, number>> = {
  welcome: 10,
  location: 15,
  profession: 15,
  exam: 15,
  subjects: 10,
  'study-style': 10,
  'exam-days': 10,
  visibility: 5,
};
export const PHOTO_WEIGHT = 10;

export const ONBOARDING_RULES = {
  maxCountries: 5,
  maxExams: 2,
  maxRequestedExams: 5,
  maxListItems: 30,
  /** The webapp's chip input limit. */
  maxChipLength: 60,
  maxLanguages: 5,
  maxExamDays: 60,
  /** Usual session length in minutes: 30, 45, 60, 90 or a custom whole number in range. */
  minSessionMinutes: 5,
  maxSessionMinutes: 180,
  partnerLevels: ['similar', 'any'] as const,
  visibility: ['same-exam', 'everyone', 'invite-only'] as const,
  daySlots: ['morning', 'afternoon', 'evening'] as const,
  maxSuggestedPartners: 3,
} as const;

/** The hours each part of the day covers (webapp exam-days-utils.ts SLOT_WINDOWS). */
export const SLOT_WINDOWS = {
  morning: { start: '06:00', end: '12:00' },
  afternoon: { start: '12:00', end: '18:00' },
  evening: { start: '18:00', end: '23:30' },
} as const;

export const ONBOARDING_ERROR_CODES = {
  invalidAnswer: 'ONBOARDING_INVALID_ANSWER',
  incomplete: 'ONBOARDING_INCOMPLETE',
  photoTooLarge: 'PHOTO_TOO_LARGE',
  photoUnsupported: 'PHOTO_UNSUPPORTED_TYPE',
  photoTooSmall: 'PHOTO_TOO_SMALL',
} as const;

/** Multipart field name of the profile photo. */
export const CANDIDATE_PHOTO_FIELD = 'photo';

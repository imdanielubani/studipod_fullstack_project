import {
  ABOUT_MAX,
  CUSTOM_SESSION_RANGE,
  ONBOARDING_ERROR_CODES,
  PARTNER_LEVELS,
  SESSION_LENGTHS,
  type LocationAnswer,
  type OnboardingProgress,
  type PartnerLevel,
  type ProfessionAnswer,
  type StudyStyleAnswer,
} from '@/features/onboarding/api';
import { isApiError } from '@/lib/api/api-error';

/**
 * Settings › Profile and Location with an API: what they read from and send to the onboarding
 * answers (`GET /onboarding`, `PUT /onboarding/steps/location|profession|study-style`). Pure
 * functions, so the rules can be tested without the page.
 */

/** Countries a candidate may have at once (the API's limit). */
export const MAX_COUNTRIES = 5;
/** Study languages a candidate may have (the API's limit). */
export const MAX_LANGUAGES = 5;
/** Usual session length until the study style is saved (the onboarding default). */
export const DEFAULT_SESSION_MINUTES = 60;
export const DEFAULT_PARTNER_LEVEL: PartnerLevel = 'similar';

/** An HTML tag or entity: the API refuses these in "About you" (plain text only). */
const HTML = /<\/?[a-z!?][^>]*>|&(?:#\d+|#x[\da-f]+|[a-z]+);/i;

export type AboutProblem = 'html' | 'long';

/** Why "About you" can't be saved, or null. Checked again by the API. */
export function aboutProblem(text: string): AboutProblem | null {
  const trimmed = text.trim();
  if (trimmed.length > ABOUT_MAX) return 'long';
  return HTML.test(trimmed) ? 'html' : null;
}

/** True for a whole number of minutes the custom length allows (5 to 180). */
export function isAllowedSessionLength(minutes: number): boolean {
  return (
    Number.isInteger(minutes) &&
    minutes >= CUSTOM_SESSION_RANGE.min &&
    minutes <= CUSTOM_SESSION_RANGE.max
  );
}

export function isPresetSessionLength(minutes: number): boolean {
  return (SESSION_LENGTHS as readonly number[]).includes(minutes);
}

// Location ------------------------------------------------------------------------------

export type PlaceDraft = {
  country: string | null;
  regionId: string | null;
  timezone: string | null;
};

export function placeOf(progress: OnboardingProgress): PlaceDraft {
  const saved = progress.answers.location;
  return saved
    ? { country: saved.homeCountry, regionId: saved.regionId, timezone: saved.timezone }
    : { country: null, regionId: null, timezone: null };
}

/**
 * The countries to send with a new home country: the new one first, then the others already
 * saved (so exams chosen for them stay allowed), up to the API's limit of five.
 */
export function countriesWith(home: string, saved: readonly string[] = []): string[] {
  return [home, ...saved.filter((code) => code !== home)].slice(0, MAX_COUNTRIES);
}

/** The answer to save, or null while the country, region or timezone is missing. */
export function locationAnswerOf(
  draft: PlaceDraft,
  saved: LocationAnswer | undefined,
): LocationAnswer | null {
  if (!draft.country || !draft.regionId || !draft.timezone) return null;
  return {
    countries: countriesWith(draft.country, saved?.countries),
    homeCountry: draft.country,
    regionId: draft.regionId,
    timezone: draft.timezone,
  };
}

// Profile -------------------------------------------------------------------------------

/** What Settings › Profile edits, kept as the API stores it. */
export type ProfileDraft = {
  /** The profession's category; null until known (it comes from the catalogue). */
  categoryId: string | null;
  professionId: string | null;
  educationId: string | null;
  about: string;
  sessionLength: number;
  isCustomLength: boolean;
  /** The main study language (the first of the study style's languages). */
  studyLanguage: string | null;
  partnerLevel: PartnerLevel;
};

export function profileDraftOf(
  progress: OnboardingProgress,
  categoryId: string | null = null,
): ProfileDraft {
  const profession = progress.answers.profession;
  const style = progress.answers['study-style'];
  const minutes = style?.sessionMinutes ?? DEFAULT_SESSION_MINUTES;
  return {
    categoryId,
    professionId: profession?.professionId ?? null,
    educationId: profession?.educationLevelId ?? null,
    about: profession?.about ?? '',
    sessionLength: minutes,
    isCustomLength: !isPresetSessionLength(minutes),
    studyLanguage: style?.languages[0] ?? null,
    partnerLevel:
      PARTNER_LEVELS.find((level) => level === style?.partnerLevel) ?? DEFAULT_PARTNER_LEVEL,
  };
}

/** Profession, education level and About you: `PUT /onboarding/steps/profession`. */
export function professionAnswerOf(draft: ProfileDraft): ProfessionAnswer {
  return {
    professionId: draft.professionId,
    educationLevelId: draft.educationId,
    about: draft.about.trim() || null,
  };
}

/**
 * Session length, partner level and the main language: `PUT /onboarding/steps/study-style`.
 * The other languages chosen in onboarding stay, after the main one. Null without a language.
 */
export function studyStyleAnswerOf(
  draft: ProfileDraft,
  saved: StudyStyleAnswer | undefined,
): StudyStyleAnswer | null {
  if (!draft.studyLanguage) return null;
  const others = (saved?.languages ?? []).filter((code) => code !== draft.studyLanguage);
  return {
    languages: [draft.studyLanguage, ...others].slice(0, MAX_LANGUAGES),
    sessionMinutes: draft.sessionLength,
    partnerLevel: draft.partnerLevel,
  };
}

/** Which answers differ from what is saved (category alone isn't saved). */
export function changedParts(draft: ProfileDraft, saved: ProfileDraft) {
  return {
    profession:
      draft.professionId !== saved.professionId ||
      draft.educationId !== saved.educationId ||
      draft.about.trim() !== saved.about.trim(),
    studyStyle:
      draft.sessionLength !== saved.sessionLength ||
      draft.studyLanguage !== saved.studyLanguage ||
      draft.partnerLevel !== saved.partnerLevel,
  };
}

// Photo ---------------------------------------------------------------------------------

export type PhotoProblem = 'type' | 'size' | 'small' | 'upload' | 'remove';

/** What went wrong with an upload, from the API's error code. */
export function photoProblemOf(error: unknown): PhotoProblem {
  if (!isApiError(error)) return 'upload';
  if (error.code === ONBOARDING_ERROR_CODES.photoTooLarge) return 'size';
  if (error.code === ONBOARDING_ERROR_CODES.photoUnsupported) return 'type';
  if (error.code === 'PHOTO_TOO_SMALL') return 'small';
  return 'upload';
}

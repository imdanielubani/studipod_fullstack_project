/**
 * Home API (studipod-backend `GET /v1/home`, Swagger tag "Home"): the figures only Home
 * needs. Everything else on Home comes from the APIs that own it (Sessions, Find partners,
 * Groups, Messages, My exams). Every time is an ISO 8601 UTC string.
 */

/** Onboarding steps, in step order (the same ids as onboarding). */
export const PROFILE_STEPS = [
  'welcome',
  'location',
  'profession',
  'exam',
  'exam-days',
  'subjects',
  'study-style',
  'visibility',
] as const;

/** Something that would raise profile completion: an onboarding step, or a photo. */
export const PROFILE_ITEMS = [...PROFILE_STEPS, 'photo'] as const;
export type ProfileItem = (typeof PROFILE_ITEMS)[number];

export type HomeSummary = {
  /** Monday 00:00 to the next Monday 00:00 in the candidate's time zone. */
  week: { startsAt: string; endsAt: string; timeZone: string };
  /** Booked sessions (confirmed or completed) starting this week. */
  sessionsThisWeek: number;
  /** Minutes of this week's sessions that have ended and that the candidate joined. */
  practiceMinutesThisWeek: number;
  profile: {
    /** 0 to 100, as onboarding counts it. */
    completion: number;
    /** Steps in step order, then the photo. Empty at 100%. */
    missing: ProfileItem[];
  };
};

export const HOME_ERROR_CODES = {
  /** Client-side: this build has no API. */
  unavailable: 'HOME_UNAVAILABLE',
} as const;

export interface HomeApi {
  summary(): Promise<HomeSummary>;
}

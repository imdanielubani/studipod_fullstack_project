// Matching rules shared by Find partners (webapp) and Matching › Configuration (admin).
// Partners are found by exam: everyone in the pool shares an exam, and every factor below
// is about that exam or about studying together. Profession is not a factor; it is only
// shown on cards and profiles as part of who someone is.

export const FACTOR_KEYS = ['exam', 'availability', 'subjects', 'weakAreas', 'timezone'] as const;
export type FactorKey = (typeof FACTOR_KEYS)[number];

export const SORT_OPTIONS = ['best', 'online', 'sessions', 'newest'] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export const TIMEZONE_RANGES = ['any', 'near', 'same'] as const;
export type TimezoneRange = (typeof TIMEZONE_RANGES)[number];

export const WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const RATINGS = ['excellent', 'veryGood', 'good', 'fair'] as const;
export type Rating = (typeof RATINGS)[number];

export interface MatchingSettings {
  readonly weights: Readonly<Record<FactorKey, number>>;
  readonly ratings: {
    readonly excellent: number;
    readonly veryGood: number;
    readonly good: number;
  };
  readonly minimumScore: number;
  readonly nearTimezoneHours: number;
  readonly sortOptions: readonly SortOption[];
  readonly pageSize: number;
  readonly onlineWindowMinutes: number;
  readonly requestExpiryDays: number;
  readonly noteMaxLength: number;
  readonly weeklyRequestLimit: number;
  readonly limitResetDay: Weekday;
  readonly reaskCooldownDays: number;
}

export const DEFAULT_MATCHING_SETTINGS: MatchingSettings = {
  weights: {
    exam: 25,
    availability: 25,
    subjects: 20,
    weakAreas: 20,
    timezone: 10,
  },
  ratings: { excellent: 85, veryGood: 75, good: 60 },
  minimumScore: 40,
  nearTimezoneHours: 2,
  sortOptions: ['best', 'online', 'sessions', 'newest'],
  pageSize: 6,
  onlineWindowMinutes: 5,
  requestExpiryDays: 7,
  noteMaxLength: 300,
  weeklyRequestLimit: 5,
  limitResetDay: 'monday',
  reaskCooldownDays: 30,
};

/**
 * The weights saved before profession was dropped as a factor (December 2026). Stored
 * settings still holding these exact numbers load as the new defaults; any other stored
 * weights with `profession` load with it dropped and the rest scaled back up to 100.
 */
export const LEGACY_DEFAULT_WEIGHTS = {
  exam: 25,
  availability: 25,
  subjects: 15,
  weakAreas: 15,
  profession: 10,
  timezone: 10,
} as const;

/** Allowed ranges (inclusive). The admin dashboard checks the same ones. */
export const MATCHING_LIMITS = {
  weight: { min: 0, max: 100 },
  rating: { min: 1, max: 99 },
  minimumScore: { min: 0, max: 99 },
  nearTimezoneHours: { min: 1, max: 6 },
  pageSize: { min: 6, max: 24 },
  onlineWindowMinutes: { min: 1, max: 60 },
  requestExpiryDays: { min: 1, max: 30 },
  noteMaxLength: { min: 50, max: 1000 },
  weeklyRequestLimit: { min: 1, max: 100 },
  reaskCooldownDays: { min: 0, max: 90 },
} as const;

/** The highest score shown: no two people are a perfect match. */
export const MAX_MATCH_PERCENT = 99;

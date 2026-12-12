// Matching rules shared by Find partners (webapp) and Matching › Configuration (admin).

export const FACTOR_KEYS = [
  'exam',
  'availability',
  'subjects',
  'weakAreas',
  'profession',
  'timezone',
] as const;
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
  readonly discoverDefaults: {
    readonly matchSchedule: boolean;
    readonly timezone: TimezoneRange;
    readonly onlyMyCountry: boolean;
  };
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
    subjects: 15,
    weakAreas: 15,
    profession: 10,
    timezone: 10,
  },
  ratings: { excellent: 85, veryGood: 75, good: 60 },
  minimumScore: 40,
  discoverDefaults: { matchSchedule: true, timezone: 'near', onlyMyCountry: true },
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

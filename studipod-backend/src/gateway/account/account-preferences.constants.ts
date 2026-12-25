// Settings › Language & region, saved to the account: the choices the webapp offers and the
// defaults an account has until it saves one. The database checks the same values.

export const LANGUAGES = ['en-GB'] as const;
export type Language = (typeof LANGUAGES)[number];

export const TIME_FORMATS = ['12h', '24h'] as const;
export type TimeFormat = (typeof TIME_FORMATS)[number];

/** "weekday": Thu 26 Nov 2026; "numeric": 26/11/2026; "iso": 2026-11-26. */
export const DATE_FORMATS = ['weekday', 'numeric', 'iso'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

/** The first day of calendar weeks and month grids. */
export const WEEK_STARTS = ['monday', 'sunday', 'saturday'] as const;
export type WeekStart = (typeof WEEK_STARTS)[number];

/** What an account uses before it saves a choice: the app's own defaults. */
export const DEFAULT_PREFERENCES = {
  language: 'en-GB',
  timeFormat: '12h',
  dateFormat: 'weekday',
  weekStart: 'monday',
} as const satisfies {
  language: Language;
  timeFormat: TimeFormat;
  dateFormat: DateFormat;
  weekStart: WeekStart;
};

/** Longest IANA timezone name accepted for the calendar's second timezone. */
export const TIME_ZONE_MAX_LENGTH = 64;

/**
 * The IANA timezone as given ("Asia/Kolkata"), or null when the runtime doesn't know it. The
 * name is kept as sent: the runtime would rename some zones to older spellings
 * ("Asia/Calcutta") that browsers no longer list.
 */
export function knownTimeZone(value: string): string | null {
  if (value.length === 0 || value.length > TIME_ZONE_MAX_LENGTH) return null;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: value });
    return value;
  } catch {
    return null;
  }
}

/** Where a cookie choice was made: the banner, Settings, or adopted from the device at log in. */
export const CONSENT_SOURCES = ['banner', 'settings', 'sign-in'] as const;
export type ConsentSourceName = (typeof CONSENT_SOURCES)[number];

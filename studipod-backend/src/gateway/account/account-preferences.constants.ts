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

/** Where a cookie choice was made: the banner, Settings, or adopted from the device at log in. */
export const CONSENT_SOURCES = ['banner', 'settings', 'sign-in'] as const;
export type ConsentSourceName = (typeof CONSENT_SOURCES)[number];

import { z } from 'zod';

import { setClockFormat, type ClockFormat } from '@/lib/utilities/clock';
import {
  DATE_FORMATS,
  setDateFormat,
  setWeekStart,
  WEEK_STARTS,
  type DateFormat,
  type WeekStart,
} from '@/lib/utilities/date-preferences';

import { readCookieChoices } from './cookie-choices';

/** Settings › Language & region: saved to the account (`GET /account/preferences`). */
export type LanguageChoices = {
  app: 'en-GB';
  dateFormat: DateFormat;
  timeFormat: ClockFormat;
  weekStart: WeekStart;
};

/** The react-query key of the account's choices (also `accountKeys.preferences`). */
export const PREFERENCES_QUERY_KEY = ['settings', 'account', 'preferences'] as const;

export const DEFAULT_LANGUAGE: LanguageChoices = {
  app: 'en-GB',
  dateFormat: 'weekday',
  timeFormat: '12h',
  weekStart: 'monday',
};

/**
 * A copy of the account's choices in this browser, only so the first paint after a reload
 * already shows them; the account is the source of truth and replaces it once loaded. Kept
 * while preference cookies are allowed ("Remember choices like your language").
 */
export const LANGUAGE_CACHE_KEY = 'studipod.language-region';

const cacheSchema = z.object({
  dateFormat: z.enum(DATE_FORMATS),
  timeFormat: z.enum(['12h', '24h']),
  weekStart: z.enum(WEEK_STARTS),
});

/** The copy kept in this browser, or null (none, unreadable, or preference cookies off). */
export function readCachedLanguage(): LanguageChoices | null {
  if (typeof window === 'undefined') return null;
  if (readCookieChoices()?.preferences === false) return null;
  try {
    const raw = window.localStorage.getItem(LANGUAGE_CACHE_KEY);
    if (!raw) return null;
    const parsed = cacheSchema.safeParse(JSON.parse(raw));
    return parsed.success ? { app: 'en-GB', ...parsed.data } : null;
  } catch {
    // Storage blocked (private mode) or a broken value: the account's choices load anyway.
    return null;
  }
}

/** Keeps the copy while preference cookies are allowed; forgets it otherwise (or for null). */
export function writeCachedLanguage(choices: LanguageChoices | null): void {
  if (typeof window === 'undefined') return;
  try {
    const isAllowed = readCookieChoices()?.preferences !== false;
    if (choices && isAllowed) {
      const { dateFormat, timeFormat, weekStart } = choices;
      window.localStorage.setItem(
        LANGUAGE_CACHE_KEY,
        JSON.stringify({ dateFormat, timeFormat, weekStart }),
      );
    } else {
      window.localStorage.removeItem(LANGUAGE_CACHE_KEY);
    }
  } catch {
    // Storage full or blocked: the choices still apply for this visit.
  }
}

/** Every date, time and week shown from now on follows these choices. */
export function applyLanguage(choices: LanguageChoices): void {
  setClockFormat(choices.timeFormat);
  setDateFormat(choices.dateFormat);
  setWeekStart(choices.weekStart);
}

export const isSameLanguage = (a: LanguageChoices, b: LanguageChoices): boolean =>
  a.dateFormat === b.dateFormat && a.timeFormat === b.timeFormat && a.weekStart === b.weekStart;

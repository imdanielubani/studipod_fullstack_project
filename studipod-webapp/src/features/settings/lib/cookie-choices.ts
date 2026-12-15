import { z } from 'zod';

/**
 * Cookie choices belong to this browser, not the account (they apply before signing in and
 * differ per device), so they are kept in localStorage rather than sent to the API.
 */
export const COOKIE_CHOICES_KEY = 'studipod.cookie-choices';

export type CookieChoices = { analytics: boolean; preferences: boolean };

const cookieChoicesSchema = z.object({ analytics: z.boolean(), preferences: z.boolean() });

/** The choices saved in this browser, or null when there are none (or they can't be read). */
export function readCookieChoices(): CookieChoices | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_CHOICES_KEY);
    if (!raw) return null;
    const parsed = cookieChoicesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    // Storage blocked (private mode) or a broken value: the defaults apply.
    return null;
  }
}

/** Remembers the choices in this browser; does nothing where storage is blocked. */
export function writeCookieChoices(choices: CookieChoices): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COOKIE_CHOICES_KEY, JSON.stringify(choices));
  } catch {
    // Storage full or blocked: the choice still applies for this visit.
  }
}

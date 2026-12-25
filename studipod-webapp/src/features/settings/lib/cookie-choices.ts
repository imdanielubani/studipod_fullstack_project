import { z } from 'zod';

/**
 * Cookie choices. Signed-in candidates keep them with the account (`useSaveCookieChoices`,
 * `PUT /account/preferences/consent`); this browser keeps a copy, which is all a signed-out
 * visitor has. At log in an account without a choice takes this browser's, and an account
 * with one replaces it. Never a token or anything personal.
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

/** Forgets this browser's choices (a choice that couldn't be saved, made where none was). */
export function clearCookieChoices(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(COOKIE_CHOICES_KEY);
  } catch {
    // Storage blocked: nothing was kept.
  }
}

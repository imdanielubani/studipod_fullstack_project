import { type ClockFormat } from './clock';

/**
 * The 12- or 24-hour choice belongs to this browser, like the language: it is kept in
 * localStorage only while the candidate allows preference cookies ("Remember choices like
 * your language and filters").
 */
export const CLOCK_FORMAT_KEY = 'studipod.time-format';

const isClockFormat = (value: unknown): value is ClockFormat => value === '12h' || value === '24h';

/** The saved choice, or null when there is none (or it can't be read). */
export function readClockFormat(): ClockFormat | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(CLOCK_FORMAT_KEY);
    return isClockFormat(saved) ? saved : null;
  } catch {
    // Storage blocked (private mode): 12-hour applies.
    return null;
  }
}

/** Keeps the choice, or forgets it (`null`, or preference cookies turned off). */
export function writeClockFormat(format: ClockFormat | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (format) window.localStorage.setItem(CLOCK_FORMAT_KEY, format);
    else window.localStorage.removeItem(CLOCK_FORMAT_KEY);
  } catch {
    // Storage full or blocked: the choice still applies for this visit.
  }
}

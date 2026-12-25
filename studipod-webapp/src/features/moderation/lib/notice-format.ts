import { localDayParts, numericDay } from '@/lib/utilities/date-preferences';
/** Dates on moderation screens, in the device's time zone and the date format chosen in Settings. */

const LOCALE = 'en-GB';

/** "Fri 19 Dec" (or "19/12") */
export function shortDay(iso: string): string {
  const numeric = numericDay(localDayParts(new Date(iso)), { withYear: false });
  if (numeric) return numeric;
  return new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' })
    .format(new Date(iso))
    .replace(',', '');
}

/** "19 December 2026" (or "19/12/2026") */
export function longDay(iso: string): string {
  const numeric = numericDay(localDayParts(new Date(iso)));
  if (numeric) return numeric;
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(iso),
  );
}

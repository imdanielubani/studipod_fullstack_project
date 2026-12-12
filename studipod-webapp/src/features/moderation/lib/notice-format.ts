/** Dates on moderation screens, in the device's time zone. */

const LOCALE = 'en-GB';

/** "Fri 19 Dec" */
export function shortDay(iso: string): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' })
    .format(new Date(iso))
    .replace(',', '');
}

/** "19 December 2026" */
export function longDay(iso: string): string {
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(iso),
  );
}

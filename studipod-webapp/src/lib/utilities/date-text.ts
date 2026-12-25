import { getDateFormat, numericDay, type DateFormat, type DayParts } from './date-preferences';

/**
 * Dates already written out in words ("Thu 26 Nov", "Wed 25 Nov, 8:22 PM", "26 November
 * 2026") put into the date format chosen in Settings › Language & region. Sessions keep
 * their days as such labels and work with them, and the server writes some text this way
 * (notifications); this is how they are shown. With "weekday" (the default) the text comes
 * back exactly as it is. Text people typed themselves is theirs and isn't passed here.
 */

const MONTHS = [
  ['January', 'Jan'],
  ['February', 'Feb'],
  ['March', 'Mar'],
  ['April', 'Apr'],
  ['May', 'May'],
  ['June', 'Jun'],
  ['July', 'Jul'],
  ['August', 'Aug'],
  ['September', 'Sept', 'Sep'],
  ['October', 'Oct'],
  ['November', 'Nov'],
  ['December', 'Dec'],
] as const;

const WEEKDAYS =
  'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun';
const MONTH_NAMES = MONTHS.flat().join('|');

/** An optional weekday, the day, the month and an optional year: "Thu 26 Nov 2026". */
const WORDED_DATE = new RegExp(
  `(?<![\\d:])\\b(?:(?:${WEEKDAYS}),?\\s+)?(\\d{1,2})\\s+(${MONTH_NAMES})\\b(?:,?\\s+(\\d{4})\\b)?`,
  'g',
);

/** A run of days in one month: "15–16 Sep 2027", "15 - 16 September". */
const WORDED_RANGE = new RegExp(
  `(?<![\\d:])\\b(\\d{1,2})\\s?[–-]\\s?(\\d{1,2})\\s+(${MONTH_NAMES})\\b(?:,?\\s+(\\d{4})\\b)?`,
  'g',
);

const MONTH_OF = new Map<string, number>(
  MONTHS.flatMap((names, index) => names.map((name) => [name, index + 1] as const)),
);

const DAY_MS = 86_400_000;

/** The year a day without one most likely means: the one nearest to `near`. */
function nearestYear(month: number, day: number, near: Date): number {
  const year = near.getFullYear();
  let best = year;
  for (const candidate of [year - 1, year + 1]) {
    const distance = Math.abs(new Date(candidate, month - 1, day).getTime() - near.getTime());
    const bestDistance = Math.abs(new Date(best, month - 1, day).getTime() - near.getTime());
    if (distance + DAY_MS / 2 < bestDistance) best = candidate;
  }
  return best;
}

/**
 * Every worded date in `text` in the chosen format: "Thu 26 Nov, 7:00 PM" becomes
 * "26/11, 7:00 PM" or "2026-11-26, 7:00 PM" (a day without its year is taken as the one
 * nearest to `near`, today unless given), and "15–16 Sep 2027" becomes "15/09 – 16/09/2027".
 * Weekdays on their own ("Thu") and relative words ("Today") stay as they are.
 */
export function formatDatesInText(
  text: string,
  { near = new Date(), format = getDateFormat() }: { near?: Date; format?: DateFormat } = {},
): string {
  if (format === 'weekday' || !text) return text;
  const partsOf = (dayText: string, monthText: string, yearText: unknown): DayParts | null => {
    const month = MONTH_OF.get(monthText);
    const day = Number(dayText);
    if (!month || day < 1 || day > 31) return null;
    const year = typeof yearText === 'string' ? Number(yearText) : nearestYear(month, day, near);
    return { year, month, day };
  };
  return text
    .replace(WORDED_RANGE, (match, fromText: string, toText: string, monthText: string, year) => {
      const from = partsOf(fromText, monthText, year);
      const to = partsOf(toText, monthText, year);
      if (!from || !to) return match;
      const withYear = typeof year === 'string';
      const last = numericDay(to, { withYear }, format);
      // The year once, at the end (the iso style always writes it).
      const first = numericDay(from, { withYear: false }, format);
      return first && last ? `${first} – ${last}` : match;
    })
    .replace(WORDED_DATE, (match, dayText: string, monthText: string, yearText) => {
      const parts = partsOf(dayText, monthText, yearText);
      if (!parts) return match;
      return numericDay(parts, { withYear: typeof yearText === 'string' }, format) ?? match;
    });
}

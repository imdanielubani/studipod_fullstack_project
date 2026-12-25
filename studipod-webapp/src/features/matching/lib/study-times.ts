import type { StudyTime, TimeWindow } from '../api/contract';
import { inWeekOrder, isoDayParts, numericDay } from '@/lib/utilities/date-preferences';

/**
 * Study times on Find partners (the profile's "I'm available to study", the Connect popup's
 * "Suggest times" and the times on a request), shown in the reader's own time zone. A time
 * without real moments (they gave no time zone) keeps their own date and clock.
 */

/** Monday first, as the calendars are. */
export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

const SHORT_WEEKDAY: Readonly<Record<string, Weekday>> = {
  Mon: 'mon',
  Tue: 'tue',
  Wed: 'wed',
  Thu: 'thu',
  Fri: 'fri',
  Sat: 'sat',
  Sun: 'sun',
};

/** One time as the reader sees it. */
export type ShownTime = {
  /** Stable key: their date, part of the day and clock. */
  key: string;
  /** The reader's date it starts on (ISO), for the calendar. */
  isoDate: string;
  weekday: Weekday;
  /** "Tue 14 Sep". */
  dayLabel: string;
  /** "Tue". */
  weekdayLabel: string;
  start: string;
  end: string;
  /** Shown in their own clock: they gave no time zone. */
  isTheirClock: boolean;
};

export const studyTimeKey = (time: StudyTime): string =>
  `${time.date}|${time.slot}|${time.start}|${time.end}`;

/** 24-hour "18:00" in a time zone (the reader’s when left out); shown with formatClock. */
/**
 * Formatters are slow to build and a profile shows dozens of times, so each kind is built once
 * per locale and time zone and kept.
 */
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  const known = formatters.get(key);
  if (known) return known;
  const made = new Intl.DateTimeFormat(locale, options);
  formatters.set(key, made);
  return made;
}

function clockOf(iso: string, locale: string, timeZone: string | undefined): string {
  return formatterFor(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso));
}

function partsOf(date: Date, locale: string, timeZone: string) {
  const day = formatterFor(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone,
  }).format(date);
  const weekdayLabel = formatterFor(locale, { weekday: 'short', timeZone }).format(date);
  const english = formatterFor('en-GB', { weekday: 'short', timeZone }).format(date);
  const isoDate = formatterFor('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  }).format(date);
  // "Tue, 14 Sep" in some engines: the comma isn't needed between weekday and date.
  return {
    dayLabel: numericDay(isoDayParts(isoDate), { withYear: false }) ?? day.replace(',', ''),
    weekdayLabel,
    weekday: SHORT_WEEKDAY[english] ?? 'mon',
    isoDate,
  };
}

/** How the reader sees one time: in their own zone when the moments are known. */
export function showTime(
  window: TimeWindow,
  locale: string,
  timeZone: string | undefined,
): ShownTime {
  const key = studyTimeKey(window);
  if (window.startsAt && window.endsAt) {
    const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    return {
      key,
      ...partsOf(new Date(window.startsAt), locale, zone),
      start: clockOf(window.startsAt, locale, zone),
      end: clockOf(window.endsAt, locale, zone),
      isTheirClock: false,
    };
  }
  // Their own date at noon UTC: the same calendar day whatever the reader's zone.
  return {
    key,
    ...partsOf(new Date(`${window.date}T12:00:00Z`), locale, 'UTC'),
    start: window.start,
    end: window.end,
    isTheirClock: true,
  };
}

/**
 * Each weekday's time ranges (distinct, earliest first): the week strip on a profile, from
 * the first day of the week chosen in Settings.
 */
export function weekPattern(
  times: readonly ShownTime[],
  rangeOf: (time: ShownTime) => string,
): { weekday: Weekday; ranges: string[] }[] {
  return inWeekOrder(WEEKDAYS).map((weekday) => {
    const onDay = times
      .filter((time) => time.weekday === weekday && time.start)
      .sort((a, b) => a.start.localeCompare(b.start));
    return { weekday, ranges: [...new Set(onDay.map(rangeOf))] };
  });
}

/** "Europe/London" → "London"; "America/Argentina/Buenos_Aires" → "Buenos Aires". */
export function zoneCity(timeZone: string): string {
  return (timeZone.split('/').at(-1) ?? timeZone).replaceAll('_', ' ');
}

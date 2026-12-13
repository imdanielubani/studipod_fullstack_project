import { utcOffsetMinutes } from '../exams/exam-time';

// Home's week: Monday 00:00 to the next Monday 00:00 in the candidate's time zone.

export interface HomeWeek {
  readonly startsAt: Date;
  readonly endsAt: Date;
  /** The zone the week was worked out in: the candidate's, or UTC when unknown. */
  readonly timeZone: string;
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const FALLBACK_ZONE = 'UTC';

interface LocalDay {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  /** 0 for Monday to 6 for Sunday. */
  readonly weekday: number;
}

function localDay(timeZone: string, at: Date): LocalDay | null {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      weekday: 'short',
    }).formatToParts(at);
  } catch {
    return null;
  }
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  const weekday = WEEKDAYS.indexOf(value('weekday'));
  if (weekday < 0) return null;
  return {
    year: Number(value('year')),
    month: Number(value('month')),
    day: Number(value('day')),
    weekday,
  };
}

/** The UTC instant of local midnight on a calendar day in `timeZone` (DST-safe). */
function localMidnight(timeZone: string, year: number, month: number, day: number): Date {
  const wall = Date.UTC(year, month - 1, day);
  // The offset at the guess, then again at the answer, settles a clock change near midnight.
  const first = utcOffsetMinutes(timeZone, new Date(wall)) ?? 0;
  const second = utcOffsetMinutes(timeZone, new Date(wall - first * MINUTE_MS)) ?? first;
  return new Date(wall - second * MINUTE_MS);
}

/** This week (Monday to Monday) in the candidate's time zone, or in UTC without a known one. */
export function weekOf(now: Date, timeZone: string | null): HomeWeek {
  const zone = timeZone && localDay(timeZone, now) ? timeZone : FALLBACK_ZONE;
  const today = localDay(zone, now) as LocalDay;
  // Calendar arithmetic on a UTC date, so month and year ends roll over correctly.
  const monday = new Date(
    Date.UTC(today.year, today.month - 1, today.day) - today.weekday * DAY_MS,
  );
  const nextMonday = new Date(monday.getTime() + 7 * DAY_MS);
  return {
    startsAt: localMidnight(
      zone,
      monday.getUTCFullYear(),
      monday.getUTCMonth() + 1,
      monday.getUTCDate(),
    ),
    endsAt: localMidnight(
      zone,
      nextMonday.getUTCFullYear(),
      nextMonday.getUTCMonth() + 1,
      nextMonday.getUTCDate(),
    ),
    timeZone: zone,
  };
}

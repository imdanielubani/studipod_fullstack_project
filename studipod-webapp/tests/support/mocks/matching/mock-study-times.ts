import type {
  Availability,
  DaySlot,
  SuggestedTime,
  TimeWindow,
} from '@/features/matching/api/contract';

/**
 * Study times for the development mock (never in production builds): each made-up person
 * studies on a few weekdays at one part of the day, for the next three weeks, in their own
 * time zone, the way their Availability answer would read. The backend works the same out
 * from the real answers (partner-times.ts).
 */

export type MockStudyPattern = {
  /** 1 Monday to 7 Sunday. */
  weekdays: readonly number[];
  slot: DaySlot;
  start: string;
  end: string;
};

/** The signed-in mock candidate: Tuesday and Thursday evenings, Saturday mornings. */
export const MY_STUDY_PATTERNS: readonly MockStudyPattern[] = [
  { weekdays: [2, 4], slot: 'evening', start: '18:00', end: '21:00' },
  { weekdays: [6], slot: 'morning', start: '09:00', end: '11:30' },
];
export const MY_TIMEZONE = 'Europe/London';

/** Everyone else unless they say otherwise: Monday and Wednesday evenings. */
export const DEFAULT_STUDY_PATTERNS: readonly MockStudyPattern[] = [
  { weekdays: [1, 3], slot: 'evening', start: '19:00', end: '21:00' },
];

const WEEKS_AHEAD = 3;
const DAY_MS = 86_400_000;

function offsetMinutes(timeZone: string, at: Date): number {
  const part = new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'shortOffset' })
    .formatToParts(at)
    .find((item) => item.type === 'timeZoneName')?.value;
  const match = /^GMT(?:([+-])(\d{1,2})(?::(\d{2}))?)?$/.exec(part ?? '');
  if (!match?.[1]) return 0;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === '-' ? -minutes : minutes;
}

/** The real moment of a wall-clock time on a date in a time zone. */
function instant(date: string, time: string, timeZone: string): string {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const offset = offsetMinutes(timeZone, new Date(wall));
  return new Date(wall - offset * 60_000).toISOString();
}

function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(at);
}

/** Their study times for the next three weeks, soonest first, ended ones left out. */
export function mockStudyTimes(
  patterns: readonly MockStudyPattern[],
  timeZone: string,
  now: Date,
): TimeWindow[] {
  const today = Date.parse(`${localDate(now, timeZone)}T00:00:00Z`);
  const windows: TimeWindow[] = [];
  for (let day = 0; day < WEEKS_AHEAD * 7; day += 1) {
    const date = new Date(today + day * DAY_MS);
    const weekday = date.getUTCDay() || 7;
    const iso = date.toISOString().slice(0, 10);
    for (const pattern of patterns) {
      if (!pattern.weekdays.includes(weekday)) continue;
      windows.push({
        date: iso,
        slot: pattern.slot,
        start: pattern.start,
        end: pattern.end,
        startsAt: instant(iso, pattern.start, timeZone),
        endsAt: instant(iso, pattern.end, timeZone),
      });
    }
  }
  return windows
    .filter((window) => Date.parse(window.endsAt ?? '') > now.getTime())
    .sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? ''));
}

export function overlapsAny(window: TimeWindow, others: readonly TimeWindow[]): boolean {
  return others.some(
    (other) =>
      (window.startsAt ?? '') < (other.endsAt ?? '') &&
      (other.startsAt ?? '') < (window.endsAt ?? ''),
  );
}

/** Profile availability, or nothing when they keep it private. */
export function mockAvailability(
  windows: readonly TimeWindow[],
  timeZone: string,
  isHidden: boolean,
): Availability {
  return isHidden
    ? { visible: false, timezone: null, windows: [] }
    : { visible: true, timezone: timeZone, windows: [...windows] };
}

/** Your times marked against theirs (none when they keep theirs private), both free first. */
export function withBothFree(
  mine: readonly TimeWindow[],
  theirs: readonly TimeWindow[],
): SuggestedTime[] {
  return mine
    .map((window) => ({ ...window, bothFree: overlapsAny(window, theirs) }))
    .sort((a, b) => Number(b.bothFree) - Number(a.bothFree));
}

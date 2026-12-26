import { shortDate } from '@/features/calendar/lib/calendar-dates';
import type { UpcomingSession } from '@/features/sessions/lib/session-model';
import { isoOfLabel } from '@/features/sessions/lib/session-dates';

/**
 * Home's helpers: the next session and its timing, the tiles and how many groups to suggest.
 * Times are worked out on the device, so they always read in the viewer's timezone (see
 * `docs/features/home-dashboard.md`).
 */
export type HomeTileId = 'sessions' | 'practice' | 'unread' | 'upcoming';

/** The booking rules' default: Join opens this many minutes before the start. */
export const JOIN_OPENS_BEFORE_MIN = 10;

/** Suggested groups on a busy Home; more for a new candidate with nothing else to show. */
export const HOME_GROUPS_SHOWN = 4;
export const NEW_CANDIDATE_GROUPS_SHOWN = 6;

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** Whole days from the viewer's today until an ISO date (never negative). */
export function daysUntil(isoDate: string, now: Date): number {
  const target = Date.parse(`${isoDate}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.max(Math.round((target - today) / DAY_MS), 0);
}

export type DayPart = 'morning' | 'afternoon' | 'evening';

export function dayPart(hour: number): DayPart {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

export type SessionTiming = {
  start: Date;
  end: Date;
  /** `later`: after tomorrow; `date` then says which day ("Thu 17 Dec"). */
  day: 'today' | 'tomorrow' | 'later';
  date: string;
  /** `waiting`: Join is locked until it opens; `open`: Join now (from 10 min before). */
  join: 'waiting' | 'open';
  /** Minutes until the start, 0 once it has started. */
  minutesToStart: number;
};

export type NextSession = { session: UpcomingSession; timing: SessionTiming };

/** Booked sessions: Confirmed, or Rescheduled while the new time waits for an answer. */
function isBooked(session: UpcomingSession): boolean {
  return session.status === 'confirmed' || session.status === 'rescheduled';
}

function startOf(session: UpcomingSession, now: Date): Date | null {
  const todayIso = isoOf(now);
  const date = isoOfLabel(session.date, todayIso);
  if (!date) return null;
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const [hours = 0, minutes = 0] = session.start.split(':').map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

function isoOf(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * The next booked session in Sessions that hasn't ended, and when it runs relative to `now`.
 * Join opens `joinOpensMinutes` before the start (from the booking rules).
 */
export function nextSession(
  upcoming: readonly UpcomingSession[],
  now: Date,
  joinOpensMinutes: number = JOIN_OPENS_BEFORE_MIN,
): NextSession | null {
  const candidates = upcoming.flatMap((session) => {
    const start = startOf(session, now);
    if (!start || !isBooked(session)) return [];
    const end = new Date(start.getTime() + session.minutes * MINUTE_MS);
    return end.getTime() > now.getTime() ? [{ session, start }] : [];
  });
  candidates.sort((a, b) => a.start.getTime() - b.start.getTime());
  const [first] = candidates;
  if (!first) return null;
  const { start } = first;
  const end = new Date(start.getTime() + first.session.minutes * MINUTE_MS);
  const days = daysUntil(isoOf(start), now);
  const msToStart = start.getTime() - now.getTime();
  return {
    session: first.session,
    timing: {
      start,
      end,
      day: days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'later',
      date: shortDate(isoOf(start)),
      join: msToStart <= joinOpensMinutes * MINUTE_MS ? 'open' : 'waiting',
      minutesToStart: Math.max(Math.ceil(msToStart / MINUTE_MS), 0),
    },
  };
}

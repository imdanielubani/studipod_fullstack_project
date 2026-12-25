import type { ApiSession } from '@/features/sessions/api';
import { partnerOf } from '@/features/sessions/lib/session-mapper';
import { dayPartsAt, numericDay } from '@/lib/utilities/date-preferences';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** The reminder that goes out next, and the session it is for. */
export type SessionReminder = { at: Date; title: string; partner: string };

/**
 * The next confirmed session that hasn't started, and the soonest reminder for it still
 * ahead from the lead times the candidate kept. Null with no such session, no lead times,
 * or every reminder for it already sent.
 */
export function nextSessionReminder(
  sessions: readonly ApiSession[],
  reminderTimes: readonly number[],
  now: Date,
): SessionReminder | null {
  const session = sessions
    .filter((entry) => entry.status === 'confirmed' && new Date(entry.startsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  if (!session) return null;
  const partner = partnerOf(session);
  if (!partner) return null;
  const startsAt = Date.parse(session.startsAt);
  const at = reminderTimes
    .map((before) => startsAt - before * MINUTE_MS)
    .filter((time) => time > now.getTime())
    .sort((a, b) => a - b)[0];
  if (at === undefined) return null;
  return { at: new Date(at), title: session.title, partner: partner.fullName };
}

/** "2026-12-17" for an instant, in `timeZone`. */
function calendarDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export type ReminderDay = { day: 'today' | 'tomorrow' | 'other'; date: string };

/** Whether `at` is today or tomorrow in `timeZone`, with its date ("Mon 21 Dec", or "21/12") either way. */
export function reminderDay(at: Date, now: Date, timeZone: string): ReminderDay {
  const date =
    numericDay(dayPartsAt(at, timeZone), { withYear: false }) ??
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })
      .format(at)
      .replace(',', '');
  const target = calendarDay(at, timeZone);
  const today = calendarDay(now, timeZone);
  if (target === today) return { day: 'today', date };
  // Calendar arithmetic at noon UTC, so a 23 or 25 hour day can't skip or repeat a date.
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
  return { day: target === tomorrow ? 'tomorrow' : 'other', date };
}

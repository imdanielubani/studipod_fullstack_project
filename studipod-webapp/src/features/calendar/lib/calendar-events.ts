import type { PastSession, UpcomingSession } from '@/features/sessions/lib/sample-sessions';

import { isoOfLabel } from '@/features/sessions/lib/session-dates';

import { nowMinutes, today } from './calendar-clock';
import { toClock, toMinutes, type IsoDate } from './calendar-dates';

/**
 * What the calendar shows, built from Sessions (already on today's dates): booked sessions (Confirmed, or Rescheduled
 * while the new time waits for an answer) and past ones (Completed, Cancelled, Missed).
 * Requests and invitations nobody has accepted yet stay in Sessions, and declined requests
 * never happened, so neither is on the calendar.
 */
export type EventStatus = 'confirmed' | 'rescheduled' | 'completed' | 'cancelled' | 'missed';

export type CalendarEvent = {
  id: string;
  date: IsoDate;
  start: string;
  end: string;
  startMinutes: number;
  endMinutes: number;
  title: string;
  subject: string;
  partnerId: string;
  status: EventStatus;
  /** Booked sessions keep their Sessions record for the details and actions. */
  session?: UpcomingSession;
};

/** Past sessions that didn't happen have no length; they show as an hour. */
const DEFAULT_MINUTES = 60;

export function isUpcoming(event: CalendarEvent): boolean {
  return event.status === 'confirmed' || event.status === 'rescheduled';
}

function fromUpcoming(session: UpcomingSession): CalendarEvent | null {
  if (session.status === 'proposed') return null;
  const date = isoOfLabel(session.date, today());
  if (!date) return null;
  return {
    id: session.id,
    date,
    start: session.start,
    end: session.end,
    startMinutes: toMinutes(session.start),
    endMinutes: toMinutes(session.end),
    title: session.title,
    subject: session.subject,
    partnerId: session.partnerId,
    status: session.status,
    session,
  };
}

const PAST_STATUS: Readonly<Record<PastSession['outcome'], EventStatus | null>> = {
  completed: 'completed',
  cancelled: 'cancelled',
  noShow: 'missed',
  declined: null,
  expired: null,
};

function fromPast(past: PastSession): CalendarEvent | null {
  const status = PAST_STATUS[past.outcome];
  const date = isoOfLabel(past.date, today());
  if (!status || !date) return null;
  const startMinutes = toMinutes(past.start);
  const endMinutes = startMinutes + (past.minutes ?? DEFAULT_MINUTES);
  return {
    id: past.id,
    date,
    start: past.start,
    end: toClock(endMinutes),
    startMinutes,
    endMinutes,
    title: past.subject,
    subject: past.subject,
    partnerId: past.partnerId,
    status,
  };
}

function compareEvents(a: CalendarEvent, b: CalendarEvent): number {
  return a.date === b.date ? a.startMinutes - b.startMinutes : a.date.localeCompare(b.date);
}

export function buildEvents(
  upcoming: readonly UpcomingSession[],
  history: readonly PastSession[],
): CalendarEvent[] {
  const booked = upcoming.flatMap((session) => fromUpcoming(session) ?? []);
  const past = history.flatMap((session) => fromPast(session) ?? []);
  return [...booked, ...past].sort(compareEvents);
}

export function eventsOn(events: readonly CalendarEvent[], date: IsoDate): CalendarEvent[] {
  return events.filter((event) => event.date === date);
}

export function hasEventsIn(events: readonly CalendarEvent[], dates: readonly IsoDate[]): boolean {
  return events.some((event) => dates.includes(event.date));
}

/** Whether an event is over: before today, or earlier today. */
export function isPast(event: CalendarEvent): boolean {
  if (event.date !== today()) return event.date < today();
  return event.endMinutes <= nowMinutes();
}

const COMING_UP = 2;
const RECENT = 2;

/** "Coming up & recent": the next booked sessions, then the latest past ones. */
export function comingUpAndRecent(events: readonly CalendarEvent[]): CalendarEvent[] {
  const next = events.filter(isUpcoming).slice(0, COMING_UP);
  const recent = events
    .filter((event) => !isUpcoming(event))
    .reverse()
    .slice(0, RECENT);
  return [...next, ...recent];
}

/** The dot under a day in the small month: blue for booked sessions, grey for past ones. */
export function dotFor(
  events: readonly CalendarEvent[],
  date: IsoDate,
): 'upcoming' | 'past' | null {
  const onDay = eventsOn(events, date);
  if (onDay.length === 0) return null;
  return onDay.some(isUpcoming) ? 'upcoming' : 'past';
}

import type { AvatarTone } from '@/features/app-shell/components/avatar';
import {
  dayOfMonth,
  shortDate,
  shortWeekday,
  type IsoDate,
} from '@/features/calendar/lib/calendar-dates';

import {
  DISPUTE_WINDOW_DAYS,
  type ApiSession,
  type FreeSlot,
  type SessionPerson,
  type SessionsOverview,
} from '../api/contract';
import type {
  IncomingRequest,
  PastSession,
  Person,
  TimeSlot,
  TimelineStep,
  UpcomingSession,
} from './sample-sessions';
import { formatClock } from '@/lib/utilities/clock';

import { groupFor } from './session-dates';

/**
 * Turns sessions from the API into what the Sessions, Calendar and Home screens show: dates as
 * labels ("Thu 26 Nov") and times as "19:00" in the candidate's time zone (the device's unless
 * one is given), people by id, and the status timeline.
 */

export type MapContext = {
  /** The candidate's today, in their time zone. */
  today: IsoDate;
  now: Date;
  /** IANA zone; the device's when left out. */
  timeZone?: string;
};

export type MappedSessions = {
  upcoming: UpcomingSession[];
  requests: IncomingRequest[];
  history: PastSession[];
  people: Person[];
};

type Zoned = { date: IsoDate; clock: string; label: string };

const DAY_MS = 86_400_000;
const TONES: readonly AvatarTone[] = ['blue', 'rose', 'green', 'amber'];

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string | undefined): Intl.DateTimeFormat {
  const key = timeZone ?? '';
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      ...(timeZone ? { timeZone } : {}),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** The date, "19:00" and "Thu 26 Nov" of an instant, in the candidate's time zone. */
export function zoned(iso: string, timeZone?: string): Zoned {
  const parts = Object.fromEntries(
    formatterFor(timeZone)
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return { date, clock: `${parts.hour}:${parts.minute}`, label: shortDate(date) };
}

/** A steady avatar colour for a person. */
export function toneFor(id: string): AvatarTone {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length] ?? 'blue';
}

function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

/** A person from the API as the screens show them. */
export function toPerson(person: SessionPerson, timeZone?: string): Person {
  const mine = timeZone ?? deviceTimeZone();
  return {
    id: person.id,
    name: person.fullName,
    firstName: person.firstName,
    initials: person.initials,
    tone: toneFor(person.id),
    photoUrl: person.avatarUrl,
    profession: person.profession ?? '',
    city: person.city ?? '',
    isSameTimezone: !person.timeZone || !mine || person.timeZone === mine,
    isOnline: false,
    isConnected: person.isConnected,
  };
}

/** The person a session is "with": whoever asked you, or the first person you asked. */
export function partnerOf(session: ApiSession): SessionPerson | null {
  const organiser = session.participants.find((entry) => entry.role === 'organiser');
  if (session.myRole === 'invitee' && organiser) return organiser;
  return (
    session.participants.find((entry) => entry.response !== 'declined') ??
    session.participants[0] ??
    null
  );
}

/** "Wed 25 Nov, 8:22 PM", or "Today, 8:22 PM". */
function stepAt(iso: string, ctx: MapContext): string {
  const at = zoned(iso, ctx.timeZone);
  const clock = formatClock(at.clock);
  return at.date === ctx.today ? `Today, ${clock}` : `${at.label}, ${clock}`;
}

/** "Wed 2 Dec", or "today at 5:07 PM" for a deadline later today. */
function deadline(iso: string, ctx: MapContext): string {
  const at = zoned(iso, ctx.timeZone);
  return at.date === ctx.today ? `today at ${formatClock(at.clock)}` : at.label;
}

function byOf(actor: ApiSession['timeline'][number]['actor'] | undefined): 'you' | 'partner' {
  return actor === 'you' ? 'you' : 'partner';
}

function lastStep(session: ApiSession, kind: ApiSession['timeline'][number]['kind']) {
  return session.timeline.filter((step) => step.kind === kind).at(-1);
}

function timelineOf(
  session: ApiSession,
  status: UpcomingSession['status'],
  start: Zoned,
  ctx: MapContext,
): TimelineStep[] {
  const proposed = session.timeline.find((step) => step.kind === 'proposed');
  const steps: TimelineStep[] = [
    {
      kind: 'proposed',
      by: proposed ? byOf(proposed.actor) : session.myRole === 'organiser' ? 'you' : 'partner',
      at: stepAt(proposed?.at ?? session.createdAt, ctx),
    },
  ];
  if (session.status === 'confirmed') {
    const confirmed =
      session.timeline.find((step) => step.kind === 'confirmed') ??
      lastStep(session, 'newTimeAccepted');
    steps.push({
      kind: 'confirmed',
      by: byOf(confirmed?.actor),
      at: stepAt(confirmed?.at ?? session.createdAt, ctx),
    });
  }
  if (status === 'rescheduled') {
    const asked = lastStep(session, 'newTimeProposed');
    steps.push(
      { kind: 'newTimeProposed', at: stepAt(asked?.at ?? ctx.now.toISOString(), ctx) },
      { kind: 'partnerAnswers' },
    );
    return steps;
  }
  if (session.status === 'proposed') steps.push({ kind: 'partnerAnswers' });
  steps.push(
    {
      kind: 'inProgress',
      startsAt:
        start.date === ctx.today
          ? `today at ${formatClock(start.clock)}`
          : `${start.label} at ${formatClock(start.clock)}`,
    },
    { kind: 'completed' },
  );
  return steps;
}

function clockBefore(iso: string, ctx: MapContext): string {
  return zoned(iso, ctx.timeZone).clock;
}

export function toUpcoming(session: ApiSession, ctx: MapContext): UpcomingSession | null {
  const partner = partnerOf(session);
  if (!partner) return null;
  const start = zoned(session.startsAt, ctx.timeZone);
  const end = zoned(session.endsAt, ctx.timeZone);
  const status: UpcomingSession['status'] =
    session.status === 'proposed'
      ? 'proposed'
      : session.pendingTime?.proposedBy === 'you'
        ? 'rescheduled'
        : 'confirmed';
  const pending = session.pendingTime ? zoned(session.pendingTime.startsAt, ctx.timeZone) : null;
  return {
    id: session.id,
    title: session.title,
    subject: session.subject,
    exam: session.exam.name,
    partnerId: partner.id,
    status,
    group: groupFor(start.date, ctx.today),
    weekday: shortWeekday(start.date),
    dayOfMonth: dayOfMonth(start.date),
    date: start.label,
    start: start.clock,
    end: end.clock,
    minutes: session.minutes,
    isToday: start.date === ctx.today,
    visibility: session.visibility,
    ...(session.status === 'proposed' && session.expiresAt
      ? { expires: deadline(session.expiresAt, ctx) }
      : {}),
    ...(status === 'rescheduled' && pending
      ? { proposedTime: { date: pending.label, start: pending.clock } }
      : {}),
    joinOpensAt: clockBefore(session.joinOpensAt, ctx),
    timeline: timelineOf(session, status, start, ctx),
    live: {
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      canMarkNoShowAt: session.canMarkNoShowAt,
      phase: session.phase,
      isInstant: session.kind === 'instant',
      participantIds: session.participants.map((entry) => entry.id),
    },
  };
}

/** A free time from the API, ready for the time pickers. */
export function toTimeSlot(slot: FreeSlot, timeZone?: string): TimeSlot {
  const start = zoned(slot.startsAt, timeZone);
  const end = zoned(slot.endsAt, timeZone);
  return {
    id: slot.startsAt,
    date: start.label,
    start: start.clock,
    end: end.clock,
    startsAt: slot.startsAt,
  };
}

export function toRequest(session: ApiSession, ctx: MapContext): IncomingRequest | null {
  const partner = partnerOf(session);
  if (!partner) return null;
  const pending = session.pendingTime;
  // Someone suggested a new time for a booked session: the request is the new time.
  const isNewTime = session.status === 'confirmed' && pending?.proposedBy === 'partner';
  const time = isNewTime && pending ? pending : session;
  const start = zoned(time.startsAt, ctx.timeZone);
  const end = zoned(time.endsAt, ctx.timeZone);
  const sentAt =
    (isNewTime ? lastStep(session, 'newTimeProposed')?.at : undefined) ??
    session.timeline.find((step) => step.kind === 'proposed')?.at ??
    session.createdAt;
  const current = zoned(session.startsAt, ctx.timeZone);
  return {
    id: session.id,
    partnerId: partner.id,
    subject: session.subject,
    exam: session.exam.name,
    weekday: shortWeekday(start.date),
    dayOfMonth: dayOfMonth(start.date),
    date: start.label,
    start: start.clock,
    end: end.clock,
    minutes: session.minutes,
    fit: '',
    sent: zoned(sentAt, ctx.timeZone).label,
    expires: session.expiresAt ? deadline(session.expiresAt, ctx) : '',
    ...(pending?.proposedBy === 'you' && session.status === 'proposed'
      ? { suggested: toTimeSlot(pending, ctx.timeZone) }
      : {}),
    ...(isNewTime ? { replaces: { date: current.label, start: current.clock } } : {}),
  };
}

function outcomeOf(session: ApiSession): Pick<PastSession, 'outcome' | 'by'> {
  switch (session.status) {
    case 'cancelled':
      return { outcome: 'cancelled', by: byOf(session.cancellation?.by) };
    case 'declined':
      return { outcome: 'declined', by: session.myResponse === 'declined' ? 'you' : 'partner' };
    case 'expired':
      // Whoever was asked didn't answer in time.
      return { outcome: 'expired', by: session.myRole === 'organiser' ? 'partner' : 'you' };
    case 'noShow': {
      const partnerMissed = session.participants.some((entry) => entry.noShowAt !== null);
      return { outcome: 'noShow', by: partnerMissed ? 'partner' : 'you' };
    }
    default:
      return { outcome: 'completed' };
  }
}

export function toPast(session: ApiSession, ctx: MapContext): PastSession | null {
  const partner = partnerOf(session);
  if (!partner) return null;
  const start = zoned(session.startsAt, ctx.timeZone);
  const { outcome, by } = outcomeOf(session);
  const isAgainstYou = outcome === 'noShow' && by === 'you';
  const dispute = isAgainstYou ? (session.dispute?.status ?? 'none') : undefined;
  const isRecent =
    ctx.now.getTime() - new Date(session.endsAt).getTime() <= DISPUTE_WINDOW_DAYS * DAY_MS;
  return {
    id: session.id,
    date: start.label,
    start: start.clock,
    subject: session.subject,
    partnerId: partner.id,
    minutes: outcome === 'completed' ? session.minutes : null,
    outcome,
    ...(by ? { by } : {}),
    ...(dispute ? { dispute, canDispute: dispute === 'none' && isRecent } : {}),
    ...(session.feedback
      ? {
          feedback: {
            status: session.feedback.status,
            closesAt: zoned(session.feedback.closesAt, ctx.timeZone).label,
            rating: session.feedback.rating,
          },
        }
      : {}),
  };
}

function uniqueById<T extends { id: string }>(items: readonly (T | null)[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}

/** Everything Sessions, Calendar and Home show, from GET /sessions. */
export function mapOverview(overview: SessionsOverview, ctx: MapContext): MappedSessions {
  const sentByYou = overview.sent.filter((entry) => entry.myRole === 'organiser');
  const suggestedByYou = overview.sent.filter((entry) => entry.myRole === 'invitee');
  const upcoming = uniqueById([...overview.upcoming, ...sentByYou].map((s) => toUpcoming(s, ctx)));
  upcoming.sort((a, b) => (a.live?.startsAt ?? '').localeCompare(b.live?.startsAt ?? ''));
  const requests = uniqueById(
    [...overview.incoming, ...suggestedByYou].map((s) => toRequest(s, ctx)),
  );
  const history = uniqueById(overview.history.map((s) => toPast(s, ctx)));

  const everyone = [
    ...overview.upcoming,
    ...overview.incoming,
    ...overview.sent,
    ...overview.history,
  ].flatMap((session) => session.participants);
  const people = uniqueById(everyone.map((person) => toPerson(person, ctx.timeZone)));
  return { upcoming, requests, history, people };
}

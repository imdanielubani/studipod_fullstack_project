import { SESSION_RULES, type BookingSettings, type SessionPhase } from './bookings.constants';

// The timing rules of a study session, without the database.

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

type DbStatus = string;

/**
 * Where a session stands now. Confirmed sessions are upcoming, in progress or past by the
 * clock; proposed ones are upcoming; everything else is over.
 */
export function phaseOf(status: DbStatus, startsAt: Date, endsAt: Date, now: Date): SessionPhase {
  if (status === 'PROPOSED') return 'upcoming';
  if (status !== 'CONFIRMED') return 'past';
  if (now < startsAt) return 'upcoming';
  return now < endsAt ? 'inProgress' : 'past';
}

/**
 * The status a session should have now, or null when it stands: proposals past their
 * expiry lapse and confirmed sessions past their end are completed.
 */
export function sweptStatus(
  session: { status: DbStatus; expiresAt: Date | null; endsAt: Date },
  now: Date,
): 'EXPIRED' | 'COMPLETED' | null {
  if (session.status === 'PROPOSED' && session.expiresAt && session.expiresAt <= now) {
    return 'EXPIRED';
  }
  if (session.status === 'CONFIRMED' && session.endsAt <= now) return 'COMPLETED';
  return null;
}

/** Cancelling from this many hours before the start counts against reliability. */
export function isLateCancellation(startsAt: Date, now: Date, lateHours: number): boolean {
  return now.getTime() >= startsAt.getTime() - lateHours * HOUR_MS;
}

export function joinOpensAt(startsAt: Date, settings: BookingSettings): Date {
  return new Date(startsAt.getTime() - settings.joinOpensMinutes * MINUTE_MS);
}

export function noShowOpensAt(startsAt: Date, settings: BookingSettings): Date {
  return new Date(startsAt.getTime() + settings.noShowAfterMinutes * MINUTE_MS);
}

export type NoShowWindow = 'too_early' | 'open' | 'closed';

/** A no-show can be marked from a few minutes after the start until a day after the end. */
export function noShowWindow(
  startsAt: Date,
  endsAt: Date,
  now: Date,
  settings: BookingSettings,
): NoShowWindow {
  if (now < noShowOpensAt(startsAt, settings)) return 'too_early';
  const closesAt = endsAt.getTime() + SESSION_RULES.noShowGraceHours * HOUR_MS;
  return now.getTime() <= closesAt ? 'open' : 'closed';
}

/** Whether a no-show marked at `noShowAt` can still be disputed. */
export function canDispute(noShowAt: Date, now: Date): boolean {
  return now.getTime() <= noShowAt.getTime() + SESSION_RULES.disputeDays * DAY_MS;
}

export interface StrikeSource {
  readonly lateCancellationAt: Date | null;
  readonly lateClearedAt: Date | null;
  readonly noShowAt: Date | null;
  readonly noShowReversedAt: Date | null;
}

export interface StrikeCount {
  readonly lateCancellations: number;
  readonly noShows: number;
  readonly strikes: number;
  readonly lastStrikeAt: Date | null;
}

/**
 * Late cancellations not cleared and no-shows not reversed, since `since` (all time when
 * null). Each counts as one strike.
 */
export function countStrikes(seats: readonly StrikeSource[], since: Date | null): StrikeCount {
  let lateCancellations = 0;
  let noShows = 0;
  let last: number | null = null;
  const counts = (at: Date | null, undone: Date | null): boolean =>
    at !== null && undone === null && (since === null || at >= since);
  for (const seat of seats) {
    if (counts(seat.lateCancellationAt, seat.lateClearedAt) && seat.lateCancellationAt) {
      lateCancellations += 1;
      last = Math.max(last ?? 0, seat.lateCancellationAt.getTime());
    }
    if (counts(seat.noShowAt, seat.noShowReversedAt) && seat.noShowAt) {
      noShows += 1;
      last = Math.max(last ?? 0, seat.noShowAt.getTime());
    }
  }
  return {
    lateCancellations,
    noShows,
    strikes: lateCancellations + noShows,
    lastStrikeAt: last === null ? null : new Date(last),
  };
}

export interface WeeklyUsage {
  readonly used: number;
  readonly limit: number;
  readonly resetsAt: string;
}

/**
 * Sessions proposed in the last 7 days against the limit. `resetsAt` is when the oldest of
 * them drops out (a week from now when there are none).
 */
export function weeklyUsage(proposedAt: readonly Date[], limit: number, now: Date): WeeklyUsage {
  const windowMs = SESSION_RULES.weeklyWindowDays * DAY_MS;
  const inWindow = proposedAt
    .map((date) => date.getTime())
    .filter((time) => time > now.getTime() - windowMs)
    .sort((a, b) => a - b);
  const oldest = inWindow[0];
  return {
    used: inWindow.length,
    limit,
    resetsAt: new Date((oldest ?? now.getTime()) + windowMs).toISOString(),
  };
}

/** The start of the weekly window. */
export function weeklyWindowStart(now: Date): Date {
  return new Date(now.getTime() - SESSION_RULES.weeklyWindowDays * DAY_MS);
}

/** Start of the reliability window. */
export function reliabilitySince(settings: BookingSettings, now: Date): Date {
  return new Date(now.getTime() - settings.reliability.windowDays * DAY_MS);
}

/** When a proposal made now lapses: after the expiry days, and never after the start. */
export function proposalExpiry(
  kind: 'booked' | 'instant',
  startsAt: Date,
  settings: BookingSettings,
  now: Date,
): Date {
  if (kind === 'instant') {
    return new Date(now.getTime() + settings.practiseNowExpirySeconds * 1000);
  }
  const byDays = now.getTime() + settings.requestExpiryDays * DAY_MS;
  return new Date(Math.min(byDays, startsAt.getTime()));
}

export function endOf(startsAt: Date, minutes: number): Date {
  return new Date(startsAt.getTime() + minutes * MINUTE_MS);
}

import { FEEDBACK_RULES as RULES, type FeedbackStatus } from './feedback.constants';

// Who can give feedback on a session, and until when. Pure, so the API, the worker and the
// tests share one answer.

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export interface FeedbackSeat {
  readonly userId: string;
  readonly response: string;
  readonly leftAt: Date | null;
  readonly noShowAt: Date | null;
  readonly noShowReversedAt: Date | null;
}

export interface FeedbackSession {
  readonly status: string;
  readonly endsAt: Date;
  readonly participants: readonly FeedbackSeat[];
}

export interface GivenFeedback {
  readonly rating: number;
  readonly createdAt: Date;
}

/** Kept their seat: accepted, didn't leave, and not a no-show (unless it was reversed). */
export function tookPart(seat: FeedbackSeat): boolean {
  return (
    seat.response === 'ACCEPTED' &&
    seat.leftAt === null &&
    (seat.noShowAt === null || seat.noShowReversedAt !== null)
  );
}

/** Completed, or confirmed and past its end (swept to completed lazily). */
export function hasEnded(session: FeedbackSession, now: Date): boolean {
  return (
    session.status === 'COMPLETED' ||
    (session.status === 'CONFIRMED' && session.endsAt.getTime() <= now.getTime())
  );
}

/** The others who took part, in seat order. */
export function othersWhoTookPart(session: FeedbackSession, viewerId: string): FeedbackSeat[] {
  return session.participants.filter((seat) => seat.userId !== viewerId && tookPart(seat));
}

export function feedbackClosesAt(endsAt: Date): Date {
  return new Date(endsAt.getTime() + RULES.windowDays * DAY_MS);
}

export function feedbackEditableUntil(createdAt: Date): Date {
  return new Date(createdAt.getTime() + RULES.editHours * HOUR_MS);
}

/** Whether this person can give feedback on the session at all (ignoring the window). */
export function canTakePart(session: FeedbackSession, viewerId: string, now: Date): boolean {
  const me = session.participants.find((seat) => seat.userId === viewerId);
  return (
    me !== undefined &&
    tookPart(me) &&
    hasEnded(session, now) &&
    othersWhoTookPart(session, viewerId).length > 0
  );
}

/**
 * given: they already gave it. open: they can give it now. closed: the 7 days passed.
 * unavailable: not ended, they didn't take part, or nobody else did.
 */
export function feedbackStatus(
  session: FeedbackSession,
  viewerId: string,
  given: GivenFeedback | null,
  now: Date,
): FeedbackStatus {
  if (given) return 'given';
  if (!canTakePart(session, viewerId, now)) return 'unavailable';
  return now.getTime() > feedbackClosesAt(session.endsAt).getTime() ? 'closed' : 'open';
}

export function canEditFeedback(given: GivenFeedback | null, now: Date): boolean {
  return given !== null && now.getTime() <= feedbackEditableUntil(given.createdAt).getTime();
}

export interface FeedbackSummary {
  readonly status: Exclude<FeedbackStatus, 'unavailable'>;
  readonly closesAt: string;
  readonly rating: number | null;
}

/** What a Sessions list item shows ("Rate", or the rating given); null when not applicable. */
export function feedbackSummary(
  session: FeedbackSession,
  viewerId: string,
  given: GivenFeedback | null,
  now: Date,
): FeedbackSummary | null {
  const status = feedbackStatus(session, viewerId, given, now);
  if (status === 'unavailable') return null;
  return {
    status,
    closesAt: feedbackClosesAt(session.endsAt).toISOString(),
    rating: given?.rating ?? null,
  };
}

/** The tags, each once, in the fixed order. */
export function orderedTags<T extends string>(tags: readonly T[], all: readonly T[]): T[] {
  const chosen = new Set(tags);
  return all.filter((tag) => chosen.has(tag));
}

/** Plain text: trimmed, Windows line ends folded, empty becomes null. */
export function cleanComment(comment: string | null | undefined): string | null {
  if (typeof comment !== 'string') return null;
  const text = comment.replace(/\r\n?/g, '\n').trim();
  return text === '' ? null : text;
}

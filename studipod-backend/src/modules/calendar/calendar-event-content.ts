import { createHash } from 'node:crypto';
import type { CalendarEventInput } from './providers/calendar-provider';

// What a StudiPod session looks like in someone's calendar, and whether it belongs there.
// Pure: no I/O. Never includes the organiser's message, a cancellation note or anything else
// private to the session.

export interface CalendarSeat {
  readonly userId: string;
  readonly response: string;
  readonly leftAt: Date | null;
  readonly user: { readonly firstName: string; readonly lastName: string };
}

export interface CalendarSession {
  readonly id: string;
  readonly title: string;
  readonly subject: string;
  readonly status: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly participants: readonly CalendarSeat[];
}

/** write: add or update; keep: leave what is there (a past session); remove: take it out. */
export type CalendarPlan = 'write' | 'keep' | 'remove';

const FINISHED = new Set(['COMPLETED', 'NO_SHOW']);

/**
 * A session is in someone's calendar while it is confirmed and they are booked in (accepted,
 * not left). Cancelled, declined, withdrawn, expired and deleted sessions come out, and so does
 * a group session they left. Finished sessions stay as they were.
 */
export function planFor(session: CalendarSession | null, userId: string): CalendarPlan {
  if (!session) return 'remove';
  const seat = session.participants.find((entry) => entry.userId === userId);
  if (!seat || seat.response === 'DECLINED' || seat.leftAt) return 'remove';
  if (FINISHED.has(session.status)) return 'keep';
  if (session.status === 'CONFIRMED' && seat.response === 'ACCEPTED') return 'write';
  return 'remove';
}

const fullName = (seat: CalendarSeat) => `${seat.user.firstName} ${seat.user.lastName}`.trim();

/** The event's id at the provider: lowercase hex (valid for Google), the same on every try. */
export function eventKey(connectionId: string, sessionId: string): string {
  return `studipod${createHash('sha256').update(`${connectionId}:${sessionId}`).digest('hex')}`;
}

export interface EventContext {
  readonly connectionId: string;
  readonly webappUrl: string;
  readonly timeZone: string | null;
}

/**
 * The event for one person: "StudiPod session with <partner's full name>" for two people,
 * otherwise "StudiPod: <session title>", and a link to the session.
 */
export function eventFor(
  session: CalendarSession,
  userId: string,
  context: EventContext,
): CalendarEventInput & { readonly hash: string } {
  const others = session.participants.filter(
    (seat) => seat.userId !== userId && seat.response !== 'DECLINED' && !seat.leftAt,
  );
  const [only] = others;
  const title =
    others.length === 1 && only
      ? `StudiPod session with ${fullName(only)}`
      : `StudiPod: ${session.title}`;
  const link = `${context.webappUrl.replace(/\/+$/, '')}/sessions/${session.id}`;
  const lines = [
    `${session.title} (${session.subject})`,
    ...(others.length > 1 ? [`With ${others.map(fullName).join(', ')}`] : []),
    '',
    `Open the session on StudiPod: ${link}`,
    '',
    'Added by StudiPod. Changes made here are not sent back to StudiPod.',
  ];
  const content = {
    key: eventKey(context.connectionId, session.id),
    title: title.slice(0, 250),
    description: lines.join('\n'),
    startsAt: session.startsAt,
    endsAt: session.endsAt,
    timeZone: context.timeZone,
    link,
  };
  const hash = createHash('sha256')
    .update(
      JSON.stringify([
        content.title,
        content.description,
        content.startsAt.toISOString(),
        content.endsAt.toISOString(),
        content.timeZone,
      ]),
    )
    .digest('hex');
  return { ...content, hash };
}

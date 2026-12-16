import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import {
  DB_CANCEL_REASON,
  DB_KIND,
  DB_TIMELINE_KIND,
  DB_VISIBILITY,
  STATUS_FROM_DB,
  fromDb,
  type BookingSettings,
  type CancelReason,
  type ParticipantResponse,
  type ParticipantRole,
  type SessionKind,
  type SessionPhase,
  type SessionStatus,
  type TimelineKind,
  type Visibility,
} from '../../modules/bookings/bookings.constants';
import type { SessionRecord, SeatRecord } from '../../modules/bookings/bookings-store.service';
import {
  feedbackSummary,
  type FeedbackSummary,
  type GivenFeedback,
} from '../../modules/feedback/feedback-rules';
import { joinOpensAt, noShowOpensAt, phaseOf } from '../../modules/bookings/session-rules';
import { fullName, type CandidateAnswers } from '../../modules/matching/matching-pool.service';
import { cityOf, initialsOf, professionOf } from '../partners/partner-views';

// What the webapp Sessions endpoints return.

export interface PersonView {
  readonly id: string;
  readonly fullName: string;
  readonly firstName: string;
  readonly initials: string;
  readonly avatarUrl: string | null;
  readonly profession: string | null;
  readonly city: string | null;
  readonly timeZone: string | null;
  readonly isConnected: boolean;
}

export interface ParticipantView extends PersonView {
  readonly role: ParticipantRole;
  readonly response: ParticipantResponse;
  readonly noShowAt: string | null;
}

type Actor = 'you' | 'partner' | 'studipod' | null;

export interface TimelineStepView {
  readonly kind: TimelineKind;
  readonly at: string;
  readonly actor: Actor;
}

export interface SessionView {
  readonly id: string;
  readonly title: string;
  readonly subject: string;
  readonly exam: { readonly id: string; readonly name: string };
  readonly kind: SessionKind;
  readonly visibility: Visibility;
  readonly status: SessionStatus;
  readonly phase: SessionPhase;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly minutes: number;
  readonly createdAt: string;
  readonly organiserId: string;
  readonly participants: readonly ParticipantView[];
  readonly myRole: ParticipantRole;
  readonly myResponse: ParticipantResponse;
  readonly expiresAt: string | null;
  readonly pendingTime: {
    readonly startsAt: string;
    readonly endsAt: string;
    readonly proposedBy: 'you' | 'partner';
  } | null;
  readonly cancellation: {
    readonly by: 'you' | 'partner' | 'studipod';
    readonly reason: CancelReason;
    readonly isLate: boolean;
    readonly at: string;
  } | null;
  readonly cancellationMessage: string | null;
  readonly joinOpensAt: string;
  readonly canMarkNoShowAt: string;
  readonly dispute: { readonly status: 'open' | 'upheld' | 'reversed' } | null;
  /** "Rate" (open), the rating given, or closed; null when feedback doesn't apply. */
  readonly feedback: FeedbackSummary | null;
  readonly timeline: readonly TimelineStepView[];
}

/** Everything a view needs besides the session. */
export interface SessionViewContext {
  readonly viewerId: string;
  readonly now: Date;
  readonly settings: BookingSettings;
  readonly catalogue: CatalogueSnapshot;
  /** Onboarding answers of everyone in the sessions shown. */
  readonly answers: ReadonlyMap<string, CandidateAnswers>;
  /** The viewer's active partners. */
  readonly partnerIds: ReadonlySet<string>;
  /** The viewer's own feedback, by session id. */
  readonly feedback?: ReadonlyMap<string, GivenFeedback>;
  photoUrl(key: string | null): string | null;
}

const lower = <T extends string>(value: string): T => value.toLowerCase() as T;

function personView(user: SeatRecord['user'], ctx: SessionViewContext): PersonView {
  const answers = ctx.answers.get(user.id) ?? {};
  return {
    id: user.id,
    fullName: fullName(user),
    firstName: user.firstName.trim(),
    initials: initialsOf(user),
    avatarUrl: ctx.photoUrl(user.photoKey),
    profession: professionOf(answers, ctx.catalogue) || null,
    city: cityOf(answers, ctx.catalogue) || null,
    timeZone: answers.location?.timezone ?? null,
    isConnected: ctx.partnerIds.has(user.id),
  };
}

function timelineKind(kind: string): TimelineKind | null {
  if (kind === 'NEW_TIME_DECLINED') return null;
  return fromDb(DB_TIMELINE_KIND, kind);
}

function timeline(session: SessionRecord, viewerId: string): TimelineStepView[] {
  const actorOf = (event: SessionRecord['events'][number]): Actor => {
    if (event.actorAdminId) return 'studipod';
    if (!event.actorUserId) return null;
    return event.actorUserId === viewerId ? 'you' : 'partner';
  };
  const steps: TimelineStepView[] = [];
  for (const event of session.events) {
    const kind = timelineKind(event.kind);
    if (kind) steps.push({ kind, at: event.createdAt.toISOString(), actor: actorOf(event) });
  }
  if (session.status === 'EXPIRED' && session.expiresAt) {
    steps.push({ kind: 'expired', at: session.expiresAt.toISOString(), actor: null });
  }
  if (session.status === 'COMPLETED') {
    steps.push({ kind: 'completed', at: session.endsAt.toISOString(), actor: null });
  }
  return steps;
}

function cancellationOf(session: SessionRecord, viewerId: string): SessionView['cancellation'] {
  if (session.status !== 'CANCELLED' || !session.cancelledAt || !session.cancelReason) return null;
  const by = session.cancelledByAdminId
    ? 'studipod'
    : session.cancelledById === viewerId
      ? 'you'
      : 'partner';
  return {
    by,
    reason: fromDb(DB_CANCEL_REASON, session.cancelReason),
    isLate: session.cancelIsLate,
    at: session.cancelledAt.toISOString(),
  };
}

function disputeOf(session: SessionRecord, me: SeatRecord): SessionView['dispute'] {
  if (!me.noShowAt) return null;
  const dispute = session.disputes.find((item) => item.userId === me.userId);
  return dispute ? { status: lower(dispute.status) } : null;
}

/** The session as one participant sees it. The viewer must be in it. */
export function sessionView(session: SessionRecord, ctx: SessionViewContext): SessionView {
  const me = session.participants.find((seat) => seat.userId === ctx.viewerId);
  if (!me) throw new Error('The viewer is not in this session');
  const pending =
    session.pendingStartsAt && session.pendingEndsAt
      ? {
          startsAt: session.pendingStartsAt.toISOString(),
          endsAt: session.pendingEndsAt.toISOString(),
          proposedBy:
            session.pendingProposedById === ctx.viewerId ? ('you' as const) : ('partner' as const),
        }
      : null;
  return {
    id: session.id,
    title: session.title,
    subject: session.subject,
    exam: { id: session.examId, name: ctx.catalogue.exam(session.examId)?.name ?? session.examId },
    kind: fromDb(DB_KIND, session.kind),
    visibility: fromDb(DB_VISIBILITY, session.visibility),
    status: STATUS_FROM_DB[session.status] ?? 'cancelled',
    phase: phaseOf(session.status, session.startsAt, session.endsAt, ctx.now),
    startsAt: session.startsAt.toISOString(),
    endsAt: session.endsAt.toISOString(),
    minutes: session.minutes,
    createdAt: session.createdAt.toISOString(),
    organiserId: session.organiserId,
    participants: session.participants
      .filter((seat) => seat.userId !== ctx.viewerId)
      .map((seat) => ({
        ...personView(seat.user, ctx),
        role: lower<ParticipantRole>(seat.role),
        response: lower<ParticipantResponse>(seat.response),
        noShowAt: seat.noShowReversedAt ? null : (seat.noShowAt?.toISOString() ?? null),
      })),
    myRole: lower(me.role),
    myResponse: lower(me.response),
    expiresAt: session.status === 'PROPOSED' ? (session.expiresAt?.toISOString() ?? null) : null,
    pendingTime: pending,
    cancellation: cancellationOf(session, ctx.viewerId),
    cancellationMessage: session.status === 'CANCELLED' ? session.cancelMessage : null,
    joinOpensAt: joinOpensAt(session.startsAt, ctx.settings).toISOString(),
    canMarkNoShowAt: noShowOpensAt(session.startsAt, ctx.settings).toISOString(),
    dispute: disputeOf(session, me),
    feedback: feedbackSummary(
      session,
      ctx.viewerId,
      ctx.feedback?.get(session.id) ?? null,
      ctx.now,
    ),
    timeline: timeline(session, ctx.viewerId),
  };
}

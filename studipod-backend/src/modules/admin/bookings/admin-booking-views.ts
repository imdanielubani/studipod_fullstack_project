import type { CatalogueSnapshot } from '../../catalogue/catalogue-snapshot';
import {
  DB_CANCEL_REASON,
  DB_KIND,
  DB_TIMELINE_KIND,
  DB_VISIBILITY,
  STATUS_FROM_DB,
  fromDb,
  type CancelReason,
  type ParticipantResponse,
  type ParticipantRole,
  type SessionKind,
  type SessionPhase,
  type SessionStatus,
  type TimelineKind,
  type Visibility,
} from '../../bookings/bookings.constants';
import type { PersonRecord, SessionRecord } from '../../bookings/bookings-store.service';
import { phaseOf } from '../../bookings/session-rules';
import { fullName, maskEmail } from '../users/admin-users-present';
import type { AdminSessionFeedback } from './admin-session-feedback';

// What admin Bookings returns. Candidates' cancellation messages never appear here.

export interface AdminPerson {
  readonly id: string;
  readonly fullName: string;
  /** Masked, as everywhere in the admin dashboard. */
  readonly email: string;
  readonly avatarUrl: string | null;
}

export interface AdminRef {
  readonly id: string;
  readonly fullName: string;
}

export interface AdminParticipant extends AdminPerson {
  readonly role: ParticipantRole;
  readonly response: ParticipantResponse;
  readonly noShowAt: string | null;
  readonly noShowMarkedBy: AdminPerson | null;
  readonly noShowReversedAt: string | null;
}

export interface AdminSession {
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
  readonly expiresAt: string | null;
  readonly organiser: AdminPerson;
  readonly participants: readonly AdminParticipant[];
  readonly pendingTime: {
    readonly startsAt: string;
    readonly endsAt: string;
    readonly proposedBy: AdminPerson;
  } | null;
  readonly cancellation: {
    readonly by: AdminPerson | null;
    readonly byAdmin: AdminRef | null;
    readonly reason: CancelReason;
    readonly isLate: boolean;
    readonly at: string;
    readonly lateCleared: boolean;
  } | null;
}

export interface AdminTimelineStep {
  readonly kind: TimelineKind;
  readonly at: string;
  readonly actor: {
    readonly type: 'candidate' | 'admin' | 'system';
    readonly id: string | null;
    readonly fullName: string | null;
  };
  readonly note: string | null;
}

export interface AdminReschedule {
  readonly fromStartsAt: string;
  readonly toStartsAt: string;
  readonly proposedBy: AdminPerson;
  readonly at: string;
  readonly outcome: 'accepted' | 'declined' | 'pending';
}

export interface AdminDispute {
  readonly id: string;
  readonly session: { readonly id: string; readonly title: string; readonly startsAt: string };
  readonly candidate: AdminPerson;
  readonly markedBy: AdminPerson | null;
  /** What the candidate wrote to StudiPod. */
  readonly message: string | null;
  readonly createdAt: string;
  readonly status: 'open' | 'upheld' | 'reversed';
  readonly resolvedAt: string | null;
  readonly resolvedBy: AdminRef | null;
  /** The administrator's note when resolving. */
  readonly note: string | null;
}

export interface AdminSessionDetail extends AdminSession {
  readonly timeline: readonly AdminTimelineStep[];
  readonly reschedules: readonly AdminReschedule[];
  readonly dispute: AdminDispute | null;
  /** Each participant's feedback, comments included (private to StudiPod, not to admins). */
  readonly feedback: readonly AdminSessionFeedback[];
}

export interface AdminViewContext {
  readonly now: Date;
  readonly catalogue: CatalogueSnapshot;
  photoUrl(key: string | null): string | null;
}

type NamedAdmin = { id: string; firstName: string; lastName: string };

export function adminPerson(user: PersonRecord, ctx: AdminViewContext): AdminPerson {
  return {
    id: user.id,
    fullName: fullName(user.firstName, user.lastName),
    email: maskEmail(user.email),
    avatarUrl: ctx.photoUrl(user.photoKey),
  };
}

export function adminRef(admin: NamedAdmin): AdminRef {
  return { id: admin.id, fullName: fullName(admin.firstName, admin.lastName) };
}

const lower = <T extends string>(value: string): T => value.toLowerCase() as T;

function cancellationOf(
  session: SessionRecord,
  ctx: AdminViewContext,
): AdminSession['cancellation'] {
  if (session.status !== 'CANCELLED' || !session.cancelledAt || !session.cancelReason) return null;
  const seat = session.participants.find((item) => item.userId === session.cancelledById);
  return {
    by: session.cancelledBy ? adminPerson(session.cancelledBy, ctx) : null,
    byAdmin: session.cancelledByAdmin ? adminRef(session.cancelledByAdmin) : null,
    reason: fromDb(DB_CANCEL_REASON, session.cancelReason),
    isLate: session.cancelIsLate,
    at: session.cancelledAt.toISOString(),
    lateCleared: seat?.lateClearedAt != null,
  };
}

export function adminSession(session: SessionRecord, ctx: AdminViewContext): AdminSession {
  const pending =
    session.pendingStartsAt && session.pendingEndsAt && session.pendingProposedBy
      ? {
          startsAt: session.pendingStartsAt.toISOString(),
          endsAt: session.pendingEndsAt.toISOString(),
          proposedBy: adminPerson(session.pendingProposedBy, ctx),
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
    expiresAt: session.status === 'PROPOSED' ? (session.expiresAt?.toISOString() ?? null) : null,
    organiser: adminPerson(session.organiser, ctx),
    participants: session.participants.map((seat) => ({
      ...adminPerson(seat.user, ctx),
      role: lower<ParticipantRole>(seat.role),
      response: lower<ParticipantResponse>(seat.response),
      noShowAt: seat.noShowAt?.toISOString() ?? null,
      noShowMarkedBy: seat.noShowMarker ? adminPerson(seat.noShowMarker, ctx) : null,
      noShowReversedAt: seat.noShowReversedAt?.toISOString() ?? null,
    })),
    pendingTime: pending,
    cancellation: cancellationOf(session, ctx),
  };
}

function timelineOf(session: SessionRecord): AdminTimelineStep[] {
  const steps: AdminTimelineStep[] = [];
  for (const event of session.events) {
    if (event.kind === 'NEW_TIME_DECLINED') continue;
    const actor = event.actorAdmin
      ? { type: 'admin' as const, ...adminRef(event.actorAdmin) }
      : event.actorUser
        ? {
            type: 'candidate' as const,
            id: event.actorUser.id,
            fullName: fullName(event.actorUser.firstName, event.actorUser.lastName),
          }
        : { type: 'system' as const, id: null, fullName: null };
    steps.push({
      kind: fromDb(DB_TIMELINE_KIND, event.kind),
      at: event.createdAt.toISOString(),
      actor,
      note: event.note,
    });
  }
  const system = { type: 'system' as const, id: null, fullName: null };
  if (session.status === 'EXPIRED' && session.expiresAt) {
    steps.push({ kind: 'expired', at: session.expiresAt.toISOString(), actor: system, note: null });
  }
  if (session.status === 'COMPLETED') {
    steps.push({ kind: 'completed', at: session.endsAt.toISOString(), actor: system, note: null });
  }
  return steps;
}

type MoveData = { fromStartsAt?: unknown; toStartsAt?: unknown };
const moveOf = (data: unknown): MoveData => (typeof data === 'object' && data !== null ? data : {});

function reschedulesOf(session: SessionRecord, ctx: AdminViewContext): AdminReschedule[] {
  const events = session.events;
  return events.flatMap((event, index) => {
    if (event.kind !== 'NEW_TIME_PROPOSED' || !event.actorUser) return [];
    const move = moveOf(event.data);
    if (typeof move.fromStartsAt !== 'string' || typeof move.toStartsAt !== 'string') return [];
    const later = events.slice(index + 1);
    const answer = later.find(
      (item) =>
        (item.kind === 'NEW_TIME_ACCEPTED' || item.kind === 'NEW_TIME_DECLINED') &&
        moveOf(item.data).toStartsAt === move.toStartsAt,
    );
    const stillPending =
      !answer &&
      session.pendingProposedById === event.actorUserId &&
      session.pendingStartsAt?.toISOString() === move.toStartsAt;
    const outcome: AdminReschedule['outcome'] = answer
      ? answer.kind === 'NEW_TIME_ACCEPTED'
        ? 'accepted'
        : 'declined'
      : stillPending
        ? 'pending'
        : 'declined';
    return [
      {
        fromStartsAt: move.fromStartsAt,
        toStartsAt: move.toStartsAt,
        proposedBy: adminPerson(event.actorUser, ctx),
        at: event.createdAt.toISOString(),
        outcome,
      },
    ];
  });
}

type DisputeRecord = SessionRecord['disputes'][number];

export function adminDispute(
  dispute: DisputeRecord,
  session: Pick<SessionRecord, 'id' | 'title' | 'startsAt' | 'participants'>,
  ctx: AdminViewContext,
): AdminDispute {
  const seat = session.participants.find((item) => item.userId === dispute.userId);
  if (!seat) throw new Error('Dispute without a participant');
  return {
    id: dispute.id,
    session: { id: session.id, title: session.title, startsAt: session.startsAt.toISOString() },
    candidate: adminPerson(seat.user, ctx),
    markedBy: seat.noShowMarker ? adminPerson(seat.noShowMarker, ctx) : null,
    message: dispute.message,
    createdAt: dispute.createdAt.toISOString(),
    status: lower(dispute.status),
    resolvedAt: dispute.resolvedAt?.toISOString() ?? null,
    resolvedBy: dispute.resolvedBy ? adminRef(dispute.resolvedBy) : null,
    note: dispute.resolutionNote,
  };
}

export function adminSessionDetail(
  session: SessionRecord,
  ctx: AdminViewContext,
  feedback: readonly AdminSessionFeedback[] = [],
): AdminSessionDetail {
  const latest = [...session.disputes].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  )[0];
  return {
    ...adminSession(session, ctx),
    timeline: timelineOf(session),
    reschedules: reschedulesOf(session, ctx),
    dispute: latest ? adminDispute(latest, session, ctx) : null,
    feedback,
  };
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../database/prisma/generated/client';
import { DB_CANCEL_REASON } from '../../modules/bookings/bookings.constants';
import { BookingSettingsService } from '../../modules/bookings/booking-settings.service';
import {
  BookingsStoreService,
  type SeatRecord,
  type SessionRecord,
} from '../../modules/bookings/bookings-store.service';
import {
  canDispute,
  endOf,
  isLateCancellation,
  noShowOpensAt,
  noShowWindow,
} from '../../modules/bookings/session-rules';
import { NotificationEvents } from '../../modules/notifications/notification-events.service';
import type { CancelSessionDto, DisputeDto } from './dto/sessions.dto';
import {
  alreadyDisputed,
  invalidField,
  invalidState,
  notAllowed,
  sessionNotFound,
  tooEarly,
} from './sessions.errors';
import { SessionsService } from './sessions.service';
import type { SessionView } from './session-views';

type Tx = Prisma.TransactionClient;
const OPEN_STATUSES = ['PROPOSED', 'CONFIRMED'] as const;

const isOpen = (session: SessionRecord) =>
  (OPEN_STATUSES as readonly string[]).includes(session.status);
const isPresent = (seat: SeatRecord) => seat.response === 'ACCEPTED' && !seat.leftAt;

/**
 * Webapp Sessions: answering, suggesting another time, withdrawing, cancelling, marking a
 * no-show and disputing one. Every change is guarded on the state it was checked in, so two
 * people answering at once can't both win.
 */
@Injectable()
export class SessionActionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: BookingsStoreService,
    private readonly settings: BookingSettingsService,
    private readonly sessions: SessionsService,
    private readonly events: NotificationEvents,
  ) {}

  /** Accept the invitation, or the new time someone else suggested. */
  async accept(userId: string, sessionId: string, now = new Date()): Promise<SessionView> {
    const { session, seat } = await this.load(userId, sessionId, now);
    if (!isOpen(session) || seat.leftAt || seat.response === 'DECLINED') throw invalidState();
    if (session.pendingStartsAt && session.pendingProposedById !== userId) {
      await this.acceptNewTime(session, userId, now);
      await this.events.sessionChanged(session.id, {
        key: 'session.moved',
        actorId: userId,
        recipients: stillIn(session).map((other) => other.userId),
        reminders: 'schedule',
      });
    } else if (seat.response === 'PENDING' && !session.pendingProposedById) {
      await this.acceptInvitation(session, userId, now);
      await this.events.sessionChanged(session.id, {
        key: 'session.accepted',
        actorId: userId,
        recipients: [session.organiserId],
        reminders: 'schedule',
      });
    } else {
      throw invalidState();
    }
    return this.sessions.viewOne(userId, sessionId, now);
  }

  /** Decline the invitation, or the new time someone else suggested (the old time stands). */
  async decline(userId: string, sessionId: string, now = new Date()): Promise<SessionView> {
    const { session, seat } = await this.load(userId, sessionId, now);
    if (!isOpen(session) || seat.leftAt || seat.response === 'DECLINED') throw invalidState();
    if (session.pendingStartsAt && session.pendingProposedById !== userId) {
      await this.transaction(session, async (tx) => {
        await tx.studySession.update({ where: { id: session.id }, data: clearedPending() });
        await tx.studySessionEvent.create({
          data: {
            sessionId: session.id,
            kind: 'NEW_TIME_DECLINED',
            actorUserId: userId,
            data: moveData(session),
          },
        });
      });
      await this.events.sessionChanged(session.id, {
        key: 'session.declined',
        actorId: userId,
        recipients: session.pendingProposedById ? [session.pendingProposedById] : [],
      });
    } else if (seat.response === 'PENDING' && seat.role === 'INVITEE') {
      await this.declineInvitation(session, userId, now);
      await this.events.sessionChanged(session.id, {
        key: 'session.declined',
        actorId: userId,
        recipients: [session.organiserId],
        cancelRemindersFor: [userId],
      });
    } else {
      throw invalidState();
    }
    return this.sessions.viewOne(userId, sessionId, now);
  }

  /** Suggest another time (or reschedule). The current time stands until someone accepts. */
  async newTime(
    userId: string,
    sessionId: string,
    startsAtText: string,
    now = new Date(),
  ): Promise<SessionView> {
    const { session, seat } = await this.load(userId, sessionId, now);
    if (!isOpen(session) || session.kind === 'INSTANT' || session.startsAt <= now) {
      throw invalidState();
    }
    if (seat.leftAt || seat.response === 'DECLINED') throw invalidState();
    const startsAt = new Date(startsAtText);
    if (startsAt <= now) throw invalidField('startsAt', 'past', 'Choose a time in the future.');
    if (startsAt.getTime() === session.startsAt.getTime()) {
      throw invalidField('startsAt', 'same', 'Choose a different time.');
    }
    const endsAt = endOf(startsAt, session.minutes);
    await this.transaction(session, async (tx) => {
      await tx.studySession.update({
        where: { id: session.id },
        data: {
          pendingStartsAt: startsAt,
          pendingEndsAt: endsAt,
          pendingProposedById: userId,
          pendingProposedAt: now,
        },
      });
      await tx.studySessionEvent.create({
        data: {
          sessionId: session.id,
          kind: 'NEW_TIME_PROPOSED',
          actorUserId: userId,
          data: {
            fromStartsAt: session.startsAt.toISOString(),
            toStartsAt: startsAt.toISOString(),
          },
        },
      });
    });
    await this.events.sessionChanged(session.id, {
      key: 'session.moved',
      actorId: userId,
      recipients: stillIn(session).map((other) => other.userId),
    });
    return this.sessions.viewOne(userId, sessionId, now);
  }

  /** The organiser takes back a proposal nobody has accepted yet. */
  async withdraw(userId: string, sessionId: string, now = new Date()): Promise<void> {
    const { session, seat } = await this.load(userId, sessionId, now);
    if (seat.role !== 'ORGANISER') throw notAllowed('Only the organiser can withdraw a request.');
    if (session.status !== 'PROPOSED') throw invalidState();
    await this.transaction(session, async (tx) => {
      await tx.studySession.update({
        where: { id: session.id },
        data: { status: 'WITHDRAWN', ...clearedPending() },
      });
      await tx.studySessionEvent.create({
        data: { sessionId: session.id, kind: 'WITHDRAWN', actorUserId: userId },
      });
    });
    await this.events.sessionChanged(session.id, {
      key: null,
      actorId: userId,
      recipients: [],
      reminders: 'cancel',
    });
  }

  /**
   * Cancel a confirmed session. The organiser cancelling, or too few people left, cancels it
   * for everyone; otherwise this candidate leaves a group session that carries on.
   */
  async cancel(
    userId: string,
    sessionId: string,
    body: CancelSessionDto,
    now = new Date(),
  ): Promise<SessionView> {
    const { session, seat } = await this.load(userId, sessionId, now);
    if (session.status !== 'CONFIRMED' || session.endsAt <= now) throw invalidState();
    if (!isPresent(seat)) throw notAllowed();
    const settings = await this.settings.current();
    const isLate = isLateCancellation(session.startsAt, now, settings.lateCancellationHours);
    const remaining = session.participants.filter(
      (other) => other.userId !== userId && isPresent(other),
    );
    const endsForEveryone = seat.role === 'ORGANISER' || remaining.length < 2;
    await this.transaction(session, async (tx) => {
      if (endsForEveryone) {
        await tx.studySession.update({
          where: { id: session.id },
          data: {
            status: 'CANCELLED',
            cancelledAt: now,
            cancelledById: userId,
            cancelReason: DB_CANCEL_REASON[body.reason],
            cancelMessage: body.message ?? null,
            cancelIsLate: isLate,
            ...clearedPending(),
          },
        });
      }
      await tx.studySessionParticipant.update({
        where: { sessionId_userId: { sessionId: session.id, userId } },
        data: {
          ...(endsForEveryone ? {} : { leftAt: now }),
          ...(isLate ? { lateCancellationAt: now } : {}),
        },
      });
      await tx.studySessionEvent.create({
        data: {
          sessionId: session.id,
          kind: 'CANCELLED',
          actorUserId: userId,
          data: { isLate, left: !endsForEveryone },
        },
      });
    });
    await this.events.sessionChanged(
      session.id,
      endsForEveryone
        ? {
            key: 'session.cancelled',
            actorId: userId,
            recipients: stillIn(session).map((other) => other.userId),
            reminders: 'cancel',
          }
        : { key: null, actorId: userId, recipients: [], cancelRemindersFor: [userId] },
    );
    return this.sessions.viewOne(userId, sessionId, now);
  }

  /** Mark someone who didn't join. When nobody else is left, the session ends as a no-show. */
  async noShow(
    userId: string,
    sessionId: string,
    targetId: string,
    now = new Date(),
  ): Promise<SessionView> {
    const { session, seat } = await this.load(userId, sessionId, now);
    if (targetId === userId || !isPresent(seat) || (seat.noShowAt && !seat.noShowReversedAt)) {
      throw notAllowed('You can mark someone else who didn’t join.');
    }
    if (session.status !== 'CONFIRMED' && session.status !== 'COMPLETED') throw invalidState();
    const target = session.participants.find((item) => item.userId === targetId);
    if (!target || !isPresent(target)) throw notAllowed('They weren’t booked into this session.');
    if (target.noShowAt && !target.noShowReversedAt) throw invalidState();
    const settings = await this.settings.current();
    const window = noShowWindow(session.startsAt, session.endsAt, now, settings);
    if (window === 'too_early') throw tooEarly(noShowOpensAt(session.startsAt, settings));
    if (window === 'closed')
      throw invalidState('It’s too late to mark a no-show for this session.');
    const present = session.participants.filter(
      (item) =>
        item.userId !== targetId && isPresent(item) && (!item.noShowAt || item.noShowReversedAt),
    );
    await this.transaction(session, async (tx) => {
      await tx.studySessionParticipant.update({
        where: { sessionId_userId: { sessionId: session.id, userId: targetId } },
        data: { noShowAt: now, noShowMarkedById: userId, noShowReversedAt: null },
      });
      if (present.length < 2) {
        await tx.studySession.update({
          where: { id: session.id },
          data: { status: 'NO_SHOW', ...clearedPending() },
        });
      }
      await tx.studySessionEvent.create({
        data: {
          sessionId: session.id,
          kind: 'NO_SHOW',
          actorUserId: userId,
          data: { userId: targetId },
        },
      });
    });
    await this.events.sessionChanged(session.id, {
      key: null,
      actorId: userId,
      recipients: [],
      ...(present.length < 2 ? { reminders: 'cancel' as const } : {}),
    });
    await this.events.sessionMissed(session.id, targetId, userId);
    return this.sessions.viewOne(userId, sessionId, now);
  }

  /** Dispute a no-show marked against this candidate, once, within the dispute window. */
  async dispute(
    userId: string,
    sessionId: string,
    body: DisputeDto,
    now = new Date(),
  ): Promise<SessionView> {
    const { session, seat } = await this.load(userId, sessionId, now);
    if (!seat.noShowAt || seat.noShowReversedAt) {
      throw notAllowed('Only a no-show marked against you can be disputed.');
    }
    if (session.disputes.some((item) => item.userId === userId)) throw alreadyDisputed();
    if (!canDispute(seat.noShowAt, now))
      throw invalidState('It’s too late to dispute this no-show.');
    try {
      await this.prisma.$transaction([
        this.prisma.bookingDispute.create({
          data: { sessionId: session.id, userId, message: body.message ?? null },
        }),
        this.prisma.studySessionEvent.create({
          data: { sessionId: session.id, kind: 'DISPUTED', actorUserId: userId },
        }),
      ]);
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw alreadyDisputed();
      }
      throw error;
    }
    await this.events.sessionChanged(session.id, { key: null, actorId: userId, recipients: [] });
    return this.sessions.viewOne(userId, sessionId, now);
  }

  private async acceptNewTime(session: SessionRecord, userId: string, now: Date): Promise<void> {
    const { pendingStartsAt, pendingEndsAt, pendingProposedById } = session;
    if (!pendingStartsAt || !pendingEndsAt || !pendingProposedById) throw invalidState();
    if (pendingStartsAt <= now) throw invalidState('The suggested time has passed.');
    await this.transaction(session, async (tx) => {
      await tx.studySession.update({
        where: { id: session.id },
        data: {
          startsAt: pendingStartsAt,
          endsAt: pendingEndsAt,
          status: 'CONFIRMED',
          expiresAt: null,
          ...clearedPending(),
        },
      });
      await tx.studySessionParticipant.updateMany({
        where: {
          sessionId: session.id,
          userId: { in: [userId, pendingProposedById] },
          response: 'PENDING',
        },
        data: { response: 'ACCEPTED', respondedAt: now },
      });
      await tx.studySessionEvent.create({
        data: {
          sessionId: session.id,
          kind: 'NEW_TIME_ACCEPTED',
          actorUserId: userId,
          data: moveData(session),
        },
      });
      if (session.status === 'PROPOSED') {
        await tx.studySessionEvent.create({
          data: { sessionId: session.id, kind: 'CONFIRMED', actorUserId: userId },
        });
      }
    });
  }

  private async acceptInvitation(session: SessionRecord, userId: string, now: Date): Promise<void> {
    const instant = session.kind === 'INSTANT';
    if (!instant && session.startsAt <= now)
      throw invalidState('This session has already started.');
    await this.transaction(session, async (tx) => {
      await tx.studySessionParticipant.update({
        where: { sessionId_userId: { sessionId: session.id, userId } },
        data: { response: 'ACCEPTED', respondedAt: now },
      });
      await tx.studySession.update({
        where: { id: session.id },
        data: {
          status: 'CONFIRMED',
          expiresAt: null,
          ...(instant && session.status === 'PROPOSED'
            ? { startsAt: now, endsAt: endOf(now, session.minutes) }
            : {}),
        },
      });
      await tx.studySessionEvent.create({
        data: { sessionId: session.id, kind: 'CONFIRMED', actorUserId: userId },
      });
    });
  }

  private async declineInvitation(
    session: SessionRecord,
    userId: string,
    now: Date,
  ): Promise<void> {
    const othersStillAsked = session.participants.some(
      (seat) => seat.role === 'INVITEE' && seat.userId !== userId && seat.response !== 'DECLINED',
    );
    await this.transaction(session, async (tx) => {
      await tx.studySessionParticipant.update({
        where: { sessionId_userId: { sessionId: session.id, userId } },
        data: { response: 'DECLINED', respondedAt: now },
      });
      if (session.status === 'PROPOSED' && !othersStillAsked) {
        await tx.studySession.update({
          where: { id: session.id },
          data: { status: 'DECLINED', ...clearedPending() },
        });
      } else if (session.pendingProposedById === userId) {
        await tx.studySession.update({ where: { id: session.id }, data: clearedPending() });
      }
      await tx.studySessionEvent.create({
        data: { sessionId: session.id, kind: 'DECLINED', actorUserId: userId },
      });
    });
  }

  /** The session (swept) and this candidate's seat in it; 404 when they aren't in it. */
  private async load(userId: string, sessionId: string, now: Date) {
    await this.store.sweep(now);
    const session = await this.store.find(sessionId);
    const seat = session?.participants.find((item) => item.userId === userId);
    if (!session || !seat || session.status === 'WITHDRAWN') throw sessionNotFound();
    return { session, seat };
  }

  /**
   * Runs the change only if the session is still as it was read (same status, time and
   * suggestion); otherwise someone else got there first.
   */
  private async transaction(session: SessionRecord, change: (tx: Tx) => Promise<void>) {
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.studySession.updateMany({
        where: {
          id: session.id,
          status: session.status,
          startsAt: session.startsAt,
          pendingProposedById: session.pendingProposedById,
          pendingStartsAt: session.pendingStartsAt,
        },
        data: { updatedAt: new Date() },
      });
      if (claimed.count === 0) throw invalidState();
      await change(tx);
    });
  }
}

/** Everyone still in the session: not declined and not left. */
function stillIn(session: SessionRecord): SeatRecord[] {
  return session.participants.filter((seat) => seat.response !== 'DECLINED' && !seat.leftAt);
}

function clearedPending() {
  return {
    pendingStartsAt: null,
    pendingEndsAt: null,
    pendingProposedById: null,
    pendingProposedAt: null,
  };
}

function moveData(session: SessionRecord) {
  return {
    fromStartsAt: session.startsAt.toISOString(),
    toStartsAt: session.pendingStartsAt?.toISOString() ?? null,
  };
}

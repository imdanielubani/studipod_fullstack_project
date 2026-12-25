import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma, type ConnectionRequest } from '../../database/prisma/generated/client';
import { examIdsOf } from '../../modules/matching/match-score';
import {
  MatchingPoolService,
  orderedPair,
  type CandidateAnswers,
} from '../../modules/matching/matching-pool.service';
import { NotificationEvents } from '../../modules/notifications/notification-events.service';
import type { SendRequestDto } from './dto/partners.dto';
import {
  alreadyConnected,
  alreadyRequested,
  emailNotVerified,
  invalidField,
  limitReached,
  requestCooldown,
  requestNotFound,
  requestNotPending,
} from './partners.errors';
import { PartnersContextService } from './partners-context.service';
import { PartnersDiscoverService } from './partners-discover.service';
import {
  personSummary,
  type PartnerView,
  type PersonSummary,
  type PresenceView,
} from './partner-views';
import { partnerView } from './partner-connections.service';
import {
  checkSuggestedTimes,
  readSuggestedTimes,
  showsAvailability,
  suggestedTimesView,
  upcomingWindows,
  type SuggestedTimeView,
  type TimeWindowView,
} from './partner-times';

export interface SentRequestView {
  readonly id: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  /** The person, with their status as the viewer may see it (as on Discover cards). */
  readonly candidate: PersonSummary & PresenceView;
  /**
   * Up to 3 times the sender suggested, still ahead, in the sender's time zone with the real
   * moments; `bothFree` when the other side is free then too (as far as the viewer may see).
   */
  readonly suggestedTimes: readonly SuggestedTimeView[];
}
export interface ReceivedRequestView extends SentRequestView {
  readonly note: string | null;
}
export interface RequestsView {
  readonly received: readonly ReceivedRequestView[];
  readonly sent: readonly SentRequestView[];
}

const DAY_MS = 86_400_000;

type RequestRow = {
  id: string;
  senderId: string;
  recipientId: string;
  matchPercent: number;
  note: string | null;
  suggestedTimes: unknown;
  createdAt: Date;
  expiresAt: Date;
};

/** Find partners › Connect and Requests: sending, answering and withdrawing. */
@Injectable()
export class PartnerRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pool: MatchingPoolService,
    private readonly context: PartnersContextService,
    private readonly discover: PartnersDiscoverService,
    private readonly events: NotificationEvents,
  ) {}

  async send(userId: string, body: SendRequestDto): Promise<SentRequestView> {
    const ctx = await this.context.view();
    const { user, answers } = await this.context.viewer(userId);
    if (!user.emailVerifiedAt) throw emailNotVerified();
    const { settings, now } = ctx;
    const note = body.note ? body.note : null;
    if (note && note.length > settings.noteMaxLength) {
      throw invalidField(
        'note',
        'too_long',
        `Keep your message to ${settings.noteMaxLength} characters.`,
      );
    }
    if (!(answers.exam?.exams ?? []).some((exam) => exam.examId === body.examId)) {
      throw invalidField('examId', 'not_yours', 'Choose one of your exams.');
    }
    const suggestedTimes = checkSuggestedTimes(body.suggestedTimes, answers, now);
    await this.context.expireStale(userId, now);
    const found = await this.discover.reachable(
      userId,
      answers,
      body.recipientId,
      ctx,
      body.examId,
    );
    if (found.relation.relation === 'connected') throw alreadyConnected();
    if (found.relation.relation !== 'none') throw alreadyRequested();
    await this.checkCooldown(userId, body.recipientId, settings.reaskCooldownDays, now);
    const allowance = await this.context.allowance(userId, settings, now);
    if (allowance.limit !== null && allowance.used >= allowance.limit) {
      await this.prisma.matchingEvent.create({ data: { userId, kind: 'LIMIT_REACHED' } });
      throw limitReached(allowance);
    }
    let created: ConnectionRequest;
    try {
      created = await this.prisma.connectionRequest.create({
        data: {
          senderId: userId,
          recipientId: body.recipientId,
          examId: body.examId,
          matchPercent: found.result.percent,
          note,
          suggestedTimes: suggestedTimes as unknown as Prisma.InputJsonValue,
          expiresAt: new Date(now.getTime() + settings.requestExpiryDays * DAY_MS),
        },
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw alreadyRequested();
      }
      throw error;
    }
    // After the commit; never fails the request.
    await this.events.partnerRequestChanged({
      key: 'partner.request-received',
      requestId: created.id,
      actorId: userId,
      recipientId: body.recipientId,
    });
    const presences = await this.context.presences(user.showOnlineStatus, [found.member.user], ctx);
    return {
      ...dates(created),
      candidate: {
        ...personSummary(found.member, created.matchPercent, ctx),
        ...hiddenUnless(presences.get(body.recipientId)),
      },
      suggestedTimes: suggestedTimesView(suggestedTimes, freeOf(found.member.answers, now), now),
    };
  }

  async list(userId: string): Promise<RequestsView> {
    const [ctx, { user, answers }] = await Promise.all([
      this.context.view(),
      this.context.viewer(userId),
    ]);
    await this.context.expireStale(userId, ctx.now);
    // Received: the viewer's own times. Sent: the recipient's, as their privacy allows.
    const mineFree = upcomingWindows(answers, ctx.now);
    const rows = await this.prisma.connectionRequest.findMany({
      where: { status: 'PENDING', OR: [{ senderId: userId }, { recipientId: userId }] },
      orderBy: { createdAt: 'desc' },
    });
    const otherIds = rows.map((row) => (row.senderId === userId ? row.recipientId : row.senderId));
    const found = await this.pool.members(otherIds);
    const members = new Map(found.map((m) => [m.user.id, m]));
    const presences = await this.context.presences(
      user.showOnlineStatus,
      found.map((m) => m.user),
      ctx,
    );
    const viewOf = (row: RequestRow, otherId: string): SentRequestView | null => {
      const member = members.get(otherId);
      if (!member) return null;
      const candidate = {
        ...personSummary(member, row.matchPercent, ctx),
        ...hiddenUnless(presences.get(otherId)),
      };
      const free = row.recipientId === userId ? mineFree : freeOf(member.answers, ctx.now);
      const suggestedTimes = suggestedTimesView(
        readSuggestedTimes(row.suggestedTimes),
        free,
        ctx.now,
      );
      return { ...dates(row), candidate, suggestedTimes };
    };
    return {
      received: rows
        .filter((row) => row.recipientId === userId)
        .map((row) => {
          const view = viewOf(row, row.senderId);
          return view ? { ...view, note: row.note } : null;
        })
        .filter((view): view is ReceivedRequestView => view !== null),
      sent: rows
        .filter((row) => row.senderId === userId)
        .map((row) => viewOf(row, row.recipientId))
        .filter((view): view is SentRequestView => view !== null),
    };
  }

  async accept(userId: string, requestId: string): Promise<PartnerView> {
    const [ctx, { user, answers }] = await Promise.all([
      this.context.view(),
      this.context.viewer(userId),
    ]);
    const request = await this.pending(requestId, { recipientId: userId }, ctx.now);
    const [userAId, userBId] = orderedPair(request.senderId, request.recipientId);
    const partnership = await this.prisma.$transaction(async (tx) => {
      const answered = await tx.connectionRequest.updateMany({
        where: { id: request.id, status: 'PENDING' },
        data: { status: 'ACCEPTED', respondedAt: ctx.now },
      });
      if (answered.count === 0) throw requestNotPending();
      const existing = await tx.partnership.findFirst({
        where: { userAId, userBId, endedAt: null },
      });
      return (
        existing ?? tx.partnership.create({ data: { userAId, userBId, requestId: request.id } })
      );
    });
    await this.events.partnerRequestChanged({
      key: 'partner.request-accepted',
      requestId: request.id,
      actorId: userId,
      recipientId: request.senderId,
    });
    const [member] = await this.pool.members([request.senderId]);
    if (!member) throw requestNotFound();
    const presences = await this.context.presences(user.showOnlineStatus, [member.user], ctx);
    return partnerView(
      member,
      partnership.createdAt,
      request.examId,
      examIdsOf(answers),
      ctx,
      presences.get(member.user.id),
    );
  }

  /** Declining is private: the sender isn't told (no notification). */
  async decline(userId: string, requestId: string): Promise<void> {
    const now = new Date();
    await this.pending(requestId, { recipientId: userId }, now);
    await this.answer(requestId, 'DECLINED', now);
  }

  async withdraw(userId: string, requestId: string): Promise<void> {
    const now = new Date();
    await this.pending(requestId, { senderId: userId }, now);
    await this.answer(requestId, 'WITHDRAWN', now);
  }

  private async answer(
    requestId: string,
    status: 'DECLINED' | 'WITHDRAWN',
    now: Date,
  ): Promise<void> {
    const changed = await this.prisma.connectionRequest.updateMany({
      where: { id: requestId, status: 'PENDING' },
      data: { status, respondedAt: now },
    });
    if (changed.count === 0) throw requestNotPending();
  }

  /** The request if this candidate is on the given side of it and it still waits for a reply. */
  private async pending(
    requestId: string,
    side: { recipientId: string } | { senderId: string },
    now: Date,
  ) {
    const request = await this.prisma.connectionRequest.findFirst({
      where: { id: requestId, ...side },
    });
    if (!request) throw requestNotFound();
    if (request.status === 'PENDING' && request.expiresAt <= now) {
      await this.prisma.connectionRequest.updateMany({
        where: { id: request.id, status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
      throw requestNotPending();
    }
    if (request.status !== 'PENDING') throw requestNotPending();
    return request;
  }

  private async checkCooldown(
    userId: string,
    recipientId: string,
    days: number,
    now: Date,
  ): Promise<void> {
    if (days === 0) return;
    const declined = await this.prisma.connectionRequest.findFirst({
      where: {
        senderId: userId,
        recipientId,
        status: 'DECLINED',
        respondedAt: { gt: new Date(now.getTime() - days * DAY_MS) },
      },
      orderBy: { respondedAt: 'desc' },
    });
    if (declined?.respondedAt) {
      throw requestCooldown(new Date(declined.respondedAt.getTime() + days * DAY_MS));
    }
  }
}

/** Someone's study times still ahead, as their privacy choice lets others see them. */
function freeOf(answers: CandidateAnswers, now: Date): TimeWindowView[] {
  return showsAvailability(answers) ? upcomingWindows(answers, now) : [];
}

/** Their status, or hidden when it couldn't be read. */
function hiddenUnless(presence: PresenceView | undefined): PresenceView {
  return presence ?? { isOnline: false, lastSeenAt: null, presenceVisible: false };
}

function dates(row: Pick<RequestRow, 'id' | 'createdAt' | 'expiresAt'>) {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  };
}

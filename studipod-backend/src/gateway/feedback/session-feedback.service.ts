import { Injectable } from '@nestjs/common';
import { AdminAlerts } from '../../modules/admin/bell/admin-alerts.service';
import { PrismaService } from '../../database/prisma.service';
import { Prisma, type SessionFeedback } from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import {
  BookingsStoreService,
  type SessionRecord,
} from '../../modules/bookings/bookings-store.service';
import {
  FEEDBACK_REPORT_REASONS,
  FEEDBACK_RULES as RULES,
  FEEDBACK_TAGS,
  type FeedbackReportReason,
  type FeedbackStatus,
  type FeedbackTag,
} from '../../modules/feedback/feedback.constants';
import {
  canEditFeedback,
  cleanComment,
  feedbackClosesAt,
  feedbackEditableUntil,
  feedbackStatus,
  orderedTags,
  othersWhoTookPart,
} from '../../modules/feedback/feedback-rules';
import { fullName } from '../../modules/matching/matching-pool.service';
import { ModerationCasesService } from '../../modules/moderation/moderation-cases.service';
import type { ReportReason } from '../../modules/moderation/moderation.constants';
import { NotificationEvents } from '../../modules/notifications/notification-events.service';
import { initialsOf } from '../partners/partner-views';
import { invalidField, sessionNotFound } from '../sessions/sessions.errors';
import type { FeedbackDto, FeedbackReportDto } from './dto/feedback.dto';
import {
  feedbackAlreadyGiven,
  feedbackAlreadyReported,
  feedbackClosed,
  feedbackEditClosed,
  feedbackNotFound,
  feedbackUnavailable,
} from './feedback.errors';

export interface FeedbackPartnerView {
  readonly id: string;
  readonly fullName: string;
  readonly firstName: string;
  readonly initials: string;
  readonly avatarUrl: string | null;
}

export interface GivenFeedbackView {
  readonly rating: number;
  readonly tags: readonly FeedbackTag[];
  readonly comment: string | null;
  readonly studyAgain: boolean | null;
  readonly reported: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FeedbackStateView {
  readonly sessionId: string;
  readonly status: FeedbackStatus;
  readonly canGive: boolean;
  readonly canEdit: boolean;
  readonly closesAt: string | null;
  readonly editableUntil: string | null;
  readonly session: {
    readonly id: string;
    readonly title: string;
    readonly subject: string;
    readonly startsAt: string;
    readonly endsAt: string;
    readonly minutes: number;
  };
  readonly partners: readonly FeedbackPartnerView[];
  readonly feedback: GivenFeedbackView | null;
  readonly options: {
    readonly tags: readonly FeedbackTag[];
    readonly ratingMax: number;
    readonly maxTags: number;
    readonly commentMax: number;
    readonly reportReasons: readonly FeedbackReportReason[];
    readonly reportDetailsMax: number;
  };
}

const UNIQUE_VIOLATION = 'P2002';

const MODERATION_REASON: Record<FeedbackReportReason, ReportReason> = {
  offensive: 'offensive',
  harassment: 'harassment',
  'no-show': 'noShow',
  fake: 'fake',
  spam: 'spam',
  other: 'other',
};

const OPTIONS: FeedbackStateView['options'] = {
  tags: FEEDBACK_TAGS,
  ratingMax: RULES.ratingMax,
  maxTags: RULES.maxTags,
  commentMax: RULES.commentMax,
  reportReasons: FEEDBACK_REPORT_REASONS,
  reportDetailsMax: RULES.reportDetailsMax,
};

/**
 * Webapp session feedback: what the feedback screen shows, giving it once within 7 days of
 * the end, and changing it for 24 hours. Ratings, tags and comments are private to StudiPod:
 * other participants never see them. "Report a problem" files a Moderation report (source
 * "sessions") through the same service as Find partners.
 */
@Injectable()
export class SessionFeedbackService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: BookingsStoreService,
    private readonly cases: ModerationCasesService,
    private readonly events: NotificationEvents,
    private readonly storage: ObjectStorage,
    private readonly alerts: AdminAlerts,
  ) {}

  async state(userId: string, sessionId: string, now = new Date()): Promise<FeedbackStateView> {
    const session = await this.load(userId, sessionId, now);
    return this.view(session, userId, await this.mine(sessionId, userId), now);
  }

  async give(
    userId: string,
    sessionId: string,
    body: FeedbackDto,
    now = new Date(),
  ): Promise<FeedbackStateView> {
    const session = await this.load(userId, sessionId, now);
    if (await this.mine(sessionId, userId)) throw feedbackAlreadyGiven();
    const status = feedbackStatus(session, userId, null, now);
    if (status === 'unavailable') throw feedbackUnavailable();
    if (status === 'closed') throw feedbackClosed(feedbackClosesAt(session.endsAt));
    this.checkReport(session, userId, body.report);
    let caseId: string | null;
    try {
      caseId = await this.prisma.$transaction(async (tx) => {
        await tx.sessionFeedback.create({
          data: {
            sessionId,
            userId,
            ...fieldsOf(body),
            reportedAt: body.report ? now : null,
            createdAt: now,
          },
        });
        return body.report ? this.fileReport(tx, userId, body.report, now) : null;
      });
    } catch (error: unknown) {
      if (isUniqueViolation(error)) throw feedbackAlreadyGiven();
      throw error;
    }
    // The "Rate your session" notice has done its job.
    await this.prisma.notification.updateMany({
      where: {
        userId,
        type: 'session.feedback',
        readAt: null,
        data: { path: ['sessionId'], equals: sessionId },
      },
      data: { readAt: now },
    });
    if (body.report) await this.events.moderationChanged();
    if (caseId) await this.alerts.moderationReported(caseId);
    return this.state(userId, sessionId, now);
  }

  async edit(
    userId: string,
    sessionId: string,
    body: FeedbackDto,
    now = new Date(),
  ): Promise<FeedbackStateView> {
    const session = await this.load(userId, sessionId, now);
    const given = await this.mine(sessionId, userId);
    if (!given) throw feedbackNotFound();
    if (!canEditFeedback(given, now))
      throw feedbackEditClosed(feedbackEditableUntil(given.createdAt));
    if (body.report && given.reportedAt) throw feedbackAlreadyReported();
    this.checkReport(session, userId, body.report);
    const caseId = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.sessionFeedback.updateMany({
        where: { id: given.id, ...(body.report ? { reportedAt: null } : {}) },
        data: { ...fieldsOf(body), ...(body.report ? { reportedAt: now } : {}) },
      });
      if (count === 0) throw feedbackAlreadyReported();
      return body.report ? this.fileReport(tx, userId, body.report, now) : null;
    });
    if (body.report) await this.events.moderationChanged();
    if (caseId) await this.alerts.moderationReported(caseId);
    return this.state(userId, sessionId, now);
  }

  /** The session, brought up to date; 404 unless the candidate has a seat in it. */
  private async load(userId: string, sessionId: string, now: Date): Promise<SessionRecord> {
    await this.store.sweep(now);
    const session = await this.store.find(sessionId);
    if (
      !session ||
      session.status === 'WITHDRAWN' ||
      !session.participants.some((seat) => seat.userId === userId)
    ) {
      throw sessionNotFound();
    }
    return session;
  }

  private mine(sessionId: string, userId: string): Promise<SessionFeedback | null> {
    return this.prisma.sessionFeedback.findUnique({
      where: { sessionId_userId: { sessionId, userId } },
    });
  }

  /** The reported person must be someone else who took part. */
  private checkReport(
    session: SessionRecord,
    userId: string,
    report: FeedbackReportDto | undefined,
  ): void {
    if (!report) return;
    const others = othersWhoTookPart(session, userId).map((seat) => seat.userId);
    if (!others.includes(report.userId)) {
      throw invalidField(
        'report.userId',
        'not_in_session',
        'Choose someone who took part in this session.',
      );
    }
  }

  private async fileReport(
    tx: Prisma.TransactionClient,
    reporterId: string,
    report: FeedbackReportDto,
    now: Date,
  ): Promise<string> {
    return this.cases.fileCandidateReport(
      tx,
      {
        reporterId,
        reportedId: report.userId,
        reason: MODERATION_REASON[report.reason],
        details: report.details ? report.details : null,
        source: 'sessions',
        messageIds: [],
      },
      now,
    );
  }

  private view(
    session: SessionRecord,
    userId: string,
    given: SessionFeedback | null,
    now: Date,
  ): FeedbackStateView {
    const status = feedbackStatus(session, userId, given, now);
    const others = new Set(othersWhoTookPart(session, userId).map((seat) => seat.userId));
    return {
      sessionId: session.id,
      status,
      canGive: status === 'open',
      canEdit: canEditFeedback(given, now),
      closesAt: status === 'unavailable' ? null : feedbackClosesAt(session.endsAt).toISOString(),
      editableUntil: given ? feedbackEditableUntil(given.createdAt).toISOString() : null,
      session: {
        id: session.id,
        title: session.title,
        subject: session.subject,
        startsAt: session.startsAt.toISOString(),
        endsAt: session.endsAt.toISOString(),
        minutes: session.minutes,
      },
      partners: session.participants
        .filter((seat) => others.has(seat.userId))
        .map(({ user }) => ({
          id: user.id,
          fullName: fullName(user),
          firstName: user.firstName.trim(),
          initials: initialsOf(user),
          avatarUrl: this.storage.publicUrlOrNull(user.photoKey),
        })),
      feedback: given ? givenView(given) : null,
      options: OPTIONS,
    };
  }
}

function fieldsOf(body: FeedbackDto) {
  return {
    rating: body.rating,
    tags: orderedTags(body.tags ?? [], FEEDBACK_TAGS),
    comment: cleanComment(body.comment),
    studyAgain: body.studyAgain ?? null,
  };
}

export function givenView(row: SessionFeedback): GivenFeedbackView {
  return {
    rating: row.rating,
    tags: orderedTags(row.tags as FeedbackTag[], FEEDBACK_TAGS),
    comment: row.comment,
    studyAgain: row.studyAgain,
    reported: row.reportedAt !== null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}

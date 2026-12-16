import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { RequestContext } from '../../../common/utils/request-context';
import { digestsMatch, generateNumericCode, hmacDigest } from '../../../common/utils/secure-token';
import { jwtConfig } from '../../../config/jwt.config';
import { PrismaService } from '../../../database/prisma.service';
import type { Announcement } from '../../../database/prisma/generated/client';
import { NotificationsProducer } from '../../../queues/producers/notifications.producer';
import { isUuid } from '../../authentication/admin/account/uuid';
import { accountLocked } from '../../authentication/admin/admin-auth.errors';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { maskEmail } from '../../authentication/admin/admin-sign-in.service';
import { SignInLockoutService } from '../../authentication/admin/sign-in-lockout.service';
import { EmailContentService } from '../../email/email-content.service';
import { EmailService } from '../../email/email.service';
import { MODERATION_RULES as CODE_RULES } from '../../moderation/moderation.constants';
import {
  EVERYONE,
  audienceJson,
  isEveryone,
  normaliseAudience,
} from '../../notifications/announcement-audience';
import {
  ANNOUNCEMENT_LOCK,
  isWithinScheduleWindow,
  nextFreeTime,
  scheduleWindow,
  takenTimes,
} from '../../notifications/announcement-schedule';
import { ANNOUNCEMENT_KEY } from '../../notifications/announcement-sender.service';
import { NOTIFICATIONS_AUDIT as AUDIT } from '../../notifications/notifications.constants';
import { PushSender } from '../../push-notifications/push-sender';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import {
  challengeExpired,
  codeExpired,
  codeIncorrect,
  resendTooSoon,
} from '../users/admin-users.errors';
import {
  AdminAnnouncementAudiences,
  type AudienceOptions,
  type AudienceView,
} from './admin-announcement-audiences.service';
import {
  announcementNotFound,
  announcementTimeTaken,
  announcementTooSoon,
  notCancellable,
  queueUnavailable,
  scheduleOutOfRange,
} from './admin-notifications.errors';
import { ADMIN_SELECT, changedBy, type ChangedBy } from './admin-notifications.shared';
import {
  announcementCounts,
  emptyCounts,
  type AnnouncementCounts,
  type DeliveryCountRow,
} from './announcement-rules';

export type AnnouncementStatus =
  'scheduled' | 'queued' | 'sending' | 'sent' | 'failed' | 'cancelled';

export interface AnnouncementView {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly push: boolean;
  readonly email: boolean;
  readonly status: AnnouncementStatus;
  readonly audience: AudienceView;
  readonly createdAt: string;
  /** The chosen time of a scheduled announcement; null when sent straight away. */
  readonly scheduledAt: string | null;
  readonly startedAt: string | null;
  readonly sentAt: string | null;
  readonly cancelledAt: string | null;
  readonly createdBy: ChangedBy | null;
  readonly cancelledBy: ChangedBy | null;
  readonly counts: AnnouncementCounts;
}

export interface AnnouncementPage {
  readonly items: AnnouncementView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  /** Every active candidate: who an announcement to everyone would reach now. */
  readonly audience: number;
  readonly pushAvailable: boolean;
  /** When an announcement may be sent now (10 minutes from any other); null for now. */
  readonly nextAllowedAt: string | null;
}

export interface AnnouncementChallenge {
  readonly challengeId: string;
  readonly maskedEmail: string;
  readonly codeExpiresAt: string;
  readonly resendAvailableAt: string;
}

export interface NewAnnouncement {
  readonly title: string;
  readonly body: string;
  readonly push: boolean;
  readonly email: boolean;
  /** Who gets it (countries, exams, verified email); left out for every active candidate. */
  readonly audience?: unknown;
  /** ISO time to send at; left out to send once confirmed. */
  readonly scheduledAt?: string;
}

const LISTED_STATUSES: readonly string[] = [
  'scheduled',
  'queued',
  'sending',
  'sent',
  'failed',
  'cancelled',
];
const MS_PER_MINUTE = 60_000;
const WITH_ADMINS = {
  createdBy: { select: ADMIN_SELECT },
  cancelledBy: { select: ADMIN_SELECT },
} as const;

type ListedRow = Announcement & {
  createdBy: Parameters<typeof changedBy>[0];
  cancelledBy: Parameters<typeof changedBy>[0];
};

/**
 * Settings › Notifications › Announcements: one message to every active candidate, or to
 * candidates in chosen home countries or preparing for chosen exams (optionally only with
 * a verified email), in-app always and push or email when chosen. Sent once confirmed, or
 * at a chosen time up to 30 days ahead (cancellable until it starts). Needs
 * notifications.announce and the administrator's emailed code (same rules as the other
 * sensitive actions); two can't start within 10 minutes of each other; audited. The worker
 * sends it in batches.
 */
@Injectable()
export class AdminAnnouncementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly producer: NotificationsProducer,
    private readonly push: PushSender,
    private readonly audit: AuditLogService,
    private readonly lockout: SignInLockoutService,
    private readonly mailer: EmailService,
    private readonly content: EmailContentService,
    private readonly audiences: AdminAnnouncementAudiences,
    @Inject(jwtConfig.KEY) private readonly jwtSettings: ConfigType<typeof jwtConfig>,
  ) {}

  async list(page: number, pageSize: number, now = new Date()): Promise<AnnouncementPage> {
    const where = { status: { in: [...LISTED_STATUSES] } };
    const [rows, total, audience, nextAllowedAt, name] = await Promise.all([
      this.prisma.announcement.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: WITH_ADMINS,
      }),
      this.prisma.announcement.count({ where }),
      this.audiences.count(EVERYONE),
      this.freeTime(now),
      this.audiences.namer(),
    ]);
    const deliveries = await this.deliveryCounts(rows.map((row) => row.id));
    return {
      items: rows.map((row) => this.view(row, deliveries, name)),
      total,
      page,
      pageSize,
      audience,
      pushAvailable: this.push.isAvailable(),
      nextAllowedAt: nextAllowedAt?.toISOString() ?? null,
    };
  }

  /** The countries and exams an audience may use (the live catalogue). */
  audienceOptions(): Promise<AudienceOptions> {
    return this.audiences.options();
  }

  /** How many active candidates an audience reaches now. */
  async audienceCount(input: unknown): Promise<{ count: number }> {
    return { count: await this.audiences.count(await this.audiences.checked(input)) };
  }

  /** Saves the announcement waiting for the code, and emails the code to the administrator. */
  async start(
    admin: AuthenticatedAdministrator,
    input: NewAnnouncement,
    context: RequestContext,
  ): Promise<AnnouncementChallenge> {
    const now = new Date();
    const audience = await this.audiences.checked(input.audience);
    const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : null;
    if (scheduledAt) assertSchedulable(scheduledAt, now);
    const at = scheduledAt ?? now;
    const availableAt = nextFreeTime(await takenTimes(this.prisma, at), at);
    if (availableAt) {
      throw scheduledAt ? announcementTimeTaken(availableAt) : announcementTooSoon(availableAt);
    }
    const code = generateNumericCode(CODE_RULES.codeLength);
    const row = await this.prisma.$transaction(async (tx) => {
      // Only the newest code of this administrator works.
      await tx.announcement.updateMany({
        where: { createdById: admin.id, status: 'awaiting-code' },
        data: { expiresAt: now },
      });
      const created = await tx.announcement.create({
        data: {
          title: input.title.trim(),
          body: input.body.trim(),
          push: input.push,
          email: input.email,
          audience: audienceJson(audience),
          scheduledAt,
          createdById: admin.id,
          codeDigest: 'pending',
          codeExpiresAt: new Date(now.getTime() + CODE_RULES.codeTtlMs),
          resendAvailableAt: new Date(now.getTime() + CODE_RULES.resendCooldownMs),
          attemptsRemaining: CODE_RULES.maxCodeAttempts,
          expiresAt: new Date(now.getTime() + CODE_RULES.challengeTtlMs),
        },
      });
      return tx.announcement.update({
        where: { id: created.id },
        data: { codeDigest: this.codeDigest(created.id, code) },
      });
    });
    await this.sendCode(admin, code, scheduledAt !== null);
    await this.audit.recordSafely({
      action: AUDIT.announcementCodeSent,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: {
        announcementId: row.id,
        push: row.push,
        email: row.email,
        audience: audienceJson(audience),
        scheduledAt: scheduledAt?.toISOString() ?? null,
      },
    });
    return this.challenge(admin, row);
  }

  async resend(
    admin: AuthenticatedAdministrator,
    challengeId: string,
  ): Promise<AnnouncementChallenge> {
    const row = await this.open(admin, challengeId);
    const now = new Date();
    if (row.resendAvailableAt > now) throw resendTooSoon(row.resendAvailableAt);
    if (row.resendCount >= CODE_RULES.maxResends) throw challengeExpired();
    const code = generateNumericCode(CODE_RULES.codeLength);
    const codeExpiresAt = new Date(now.getTime() + CODE_RULES.codeTtlMs);
    const resendAvailableAt = new Date(now.getTime() + CODE_RULES.resendCooldownMs);
    const { count } = await this.prisma.announcement.updateMany({
      where: { id: row.id, status: 'awaiting-code', resendCount: row.resendCount },
      data: {
        codeDigest: this.codeDigest(row.id, code),
        codeExpiresAt,
        resendAvailableAt,
        resendCount: { increment: 1 },
      },
    });
    if (count === 0) throw resendTooSoon(resendAvailableAt);
    await this.sendCode(admin, code, row.scheduledAt !== null);
    return this.challenge(admin, { ...row, codeExpiresAt, resendAvailableAt });
  }

  /** Checks the code, then queues the announcement for the worker. */
  async confirm(
    admin: AuthenticatedAdministrator,
    challengeId: string,
    code: string,
    context: RequestContext,
  ): Promise<AnnouncementView> {
    const row = await this.open(admin, challengeId);
    const now = new Date();
    if (row.codeExpiresAt <= now) throw codeExpired();
    const left = await this.spendAttempt(row.id);
    if (left === null) throw challengeExpired();
    if (!digestsMatch(row.codeDigest, this.codeDigest(row.id, code))) {
      await this.audit.recordSafely({
        action: AUDIT.announcementCodeFailed,
        outcome: AuditOutcome.FAILURE,
        administratorId: admin.id,
        email: admin.email,
        context,
        metadata: { announcementId: row.id, attemptsRemaining: left },
      });
      if (left > 0) throw codeIncorrect(left);
      const lockedUntil = await this.lockout.lockNow(admin.email);
      await this.prisma.adminSession.updateMany({
        where: { administratorId: admin.id, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'confirmation-code-locked' },
      });
      throw accountLocked(lockedUntil);
    }
    await this.claim(row, now);
    const audience = normaliseAudience(row.audience);
    const reach = await this.audiences.count(audience);
    if (row.scheduledAt) {
      await this.planStart(row.id, row.scheduledAt, now);
    } else if (!(await this.producer.announcement({ announcementId: row.id }))) {
      await this.prisma.announcement.update({
        where: { id: row.id },
        data: { status: 'failed', confirmedAt: null, startedAt: null },
      });
      throw queueUnavailable();
    }
    await this.audit.recordSafely({
      action: row.scheduledAt ? AUDIT.announcementScheduled : AUDIT.announcementSent,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: {
        announcementId: row.id,
        push: row.push,
        email: row.email,
        audience: audienceJson(audience),
        everyone: isEveryone(audience),
        // Who it reaches now; a scheduled one counts again when it starts.
        reach,
        scheduledAt: row.scheduledAt?.toISOString() ?? null,
        titleLength: row.title.length,
        bodyLength: row.body.length,
      },
    });
    return this.single(row.id);
  }

  /**
   * Cancels a scheduled announcement that hasn't started (any administrator with
   * notifications.announce). Audited.
   */
  async cancel(
    admin: AuthenticatedAdministrator,
    id: string,
    context: RequestContext,
  ): Promise<AnnouncementView> {
    const row = isUuid(id)
      ? await this.prisma.announcement.findUnique({
          where: { id },
          select: { id: true, status: true, scheduledAt: true },
        })
      : null;
    if (!row || !LISTED_STATUSES.includes(row.status)) throw announcementNotFound();
    const now = new Date();
    const { count } = await this.prisma.announcement.updateMany({
      where: { id: row.id, status: 'scheduled' },
      data: { status: 'cancelled', cancelledAt: now, cancelledById: admin.id },
    });
    if (count === 0) {
      const current = await this.prisma.announcement.findUnique({
        where: { id: row.id },
        select: { status: true },
      });
      throw notCancellable(current?.status ?? row.status);
    }
    if (row.scheduledAt) await this.producer.cancelAnnouncementStart(row.id, row.scheduledAt);
    await this.audit.recordSafely({
      action: AUDIT.announcementCancelled,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { announcementId: row.id, scheduledAt: row.scheduledAt?.toISOString() ?? null },
    });
    return this.single(row.id);
  }

  /**
   * Under a lock, so two administrators can't claim the same 10 minutes: a scheduled one is
   * checked against the 30-day window and every other sending time, then waits as scheduled;
   * one sent now must be 10 minutes from any other (scheduled ones included) and is queued.
   */
  private async claim(row: Announcement, now: Date): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${ANNOUNCEMENT_LOCK}))`;
      const at = row.scheduledAt ?? now;
      if (row.scheduledAt) assertSchedulable(row.scheduledAt, now);
      const availableAt = nextFreeTime(await takenTimes(tx, at, { exceptId: row.id }), at);
      if (availableAt) {
        throw row.scheduledAt
          ? announcementTimeTaken(availableAt)
          : announcementTooSoon(availableAt);
      }
      const { count } = await tx.announcement.updateMany({
        where: { id: row.id, status: 'awaiting-code' },
        data: row.scheduledAt
          ? { status: 'scheduled', confirmedAt: now }
          : { status: 'queued', confirmedAt: now, startedAt: now },
      });
      if (count === 0) throw challengeExpired();
    });
  }

  /** The worker's delayed start; when it can't be queued, the 5-minute sweep starts it. */
  private async planStart(id: string, at: Date, now: Date): Promise<void> {
    await this.producer.announcementStart({ announcementId: id }, at, now);
  }

  private async single(id: string): Promise<AnnouncementView> {
    const [saved, name] = await Promise.all([
      this.prisma.announcement.findUniqueOrThrow({ where: { id }, include: WITH_ADMINS }),
      this.audiences.namer(),
    ]);
    return this.view(saved, new Map(), name);
  }

  /** When an announcement may be sent now; null when it may. */
  private async freeTime(now: Date): Promise<Date | null> {
    return nextFreeTime(await takenTimes(this.prisma, now), now);
  }

  /** Push and email results from the delivery log (kept 30 days). */
  private async deliveryCounts(ids: readonly string[]): Promise<Map<string, AnnouncementCounts>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<DeliveryCountRow[]>`
      SELECT ref ->> 'announcementId' AS id, channel, status, count(*)::int AS n
      FROM notification_deliveries
      WHERE key = ${ANNOUNCEMENT_KEY}
        AND channel IN ('push', 'email')
        AND ref ->> 'announcementId' = ANY(${[...ids]}::text[])
      GROUP BY 1, 2, 3`;
    return announcementCounts(rows);
  }

  private view(
    row: ListedRow,
    deliveries: ReadonlyMap<string, AnnouncementCounts>,
    name: (stored: unknown) => AudienceView,
  ): AnnouncementView {
    const counts = deliveries.get(row.id) ?? emptyCounts();
    return {
      id: row.id,
      title: row.title,
      body: row.body,
      push: row.push,
      email: row.email,
      status: row.status as AnnouncementStatus,
      audience: name(row.audience),
      createdAt: row.createdAt.toISOString(),
      scheduledAt: row.scheduledAt?.toISOString() ?? null,
      startedAt:
        (row.startedAt ?? (row.scheduledAt ? null : row.confirmedAt))?.toISOString() ?? null,
      sentAt: row.sentAt?.toISOString() ?? null,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      createdBy: changedBy(row.createdBy),
      cancelledBy: changedBy(row.cancelledBy),
      counts: { ...counts, inApp: row.inAppCount },
    };
  }

  private async open(
    admin: AuthenticatedAdministrator,
    challengeId: string,
  ): Promise<Announcement> {
    const row = isUuid(challengeId)
      ? await this.prisma.announcement.findUnique({ where: { id: challengeId } })
      : null;
    if (
      !row ||
      row.createdById !== admin.id ||
      row.status !== 'awaiting-code' ||
      row.expiresAt <= new Date() ||
      row.attemptsRemaining <= 0
    ) {
      throw challengeExpired();
    }
    const lockedUntil = await this.lockout.lockedUntil(admin.email);
    if (lockedUntil) throw accountLocked(lockedUntil);
    return row;
  }

  private async spendAttempt(id: string): Promise<number | null> {
    const rows = await this.prisma.$queryRaw<{ attempts_remaining: number }[]>`
      UPDATE announcements
      SET attempts_remaining = attempts_remaining - 1, updated_at = now()
      WHERE id = ${id}::uuid AND status = 'awaiting-code' AND attempts_remaining > 0
      RETURNING attempts_remaining`;
    return rows[0]?.attempts_remaining ?? null;
  }

  private async sendCode(
    admin: AuthenticatedAdministrator,
    code: string,
    isScheduled: boolean,
  ): Promise<void> {
    const account = await this.prisma.administrator.findUnique({
      where: { id: admin.id },
      select: { firstName: true },
    });
    const message = await this.content.compose('staff.action-code', admin.email, {
      firstName: account?.firstName ?? 'there',
      code,
      action: isScheduled ? 'scheduling an announcement' : 'sending an announcement',
      minutes: String(CODE_RULES.codeTtlMs / MS_PER_MINUTE),
    });
    this.mailer.sendInBackground(message);
  }

  private challenge(
    admin: AuthenticatedAdministrator,
    row: Pick<Announcement, 'id' | 'codeExpiresAt' | 'resendAvailableAt'>,
  ): AnnouncementChallenge {
    return {
      challengeId: row.id,
      maskedEmail: maskEmail(admin.email),
      codeExpiresAt: row.codeExpiresAt.toISOString(),
      resendAvailableAt: row.resendAvailableAt.toISOString(),
    };
  }

  private codeDigest(id: string, code: string): string {
    return hmacDigest(this.jwtSettings.admin.refreshSecret, `announcement-code:${id}:${code}`);
  }
}

/** Scheduled times: at least 10 minutes and at most 30 days ahead. */
function assertSchedulable(at: Date, now: Date): void {
  if (Number.isNaN(at.getTime()) || !isWithinScheduleWindow(at, now)) {
    const { earliest, latest } = scheduleWindow(now);
    throw scheduleOutOfRange(earliest, latest);
  }
}

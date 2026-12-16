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
import { announcementTooSoon, queueUnavailable } from './admin-notifications.errors';
import { ADMIN_SELECT, changedBy, type ChangedBy } from './admin-notifications.shared';
import {
  announcementCounts,
  emptyCounts,
  nextAnnouncementAt,
  type AnnouncementCounts,
  type DeliveryCountRow,
} from './announcement-rules';

export type AnnouncementStatus = 'queued' | 'sending' | 'sent' | 'failed';

export interface AnnouncementView {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly push: boolean;
  readonly email: boolean;
  readonly status: AnnouncementStatus;
  readonly createdAt: string;
  readonly sentAt: string | null;
  readonly createdBy: ChangedBy | null;
  readonly counts: AnnouncementCounts;
}

export interface AnnouncementPage {
  readonly items: AnnouncementView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  /** Active candidates: who an announcement sent now would reach. */
  readonly audience: number;
  readonly pushAvailable: boolean;
  /** When the next announcement may be sent; null when it may be sent now. */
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
}

const SENT_STATUSES: readonly string[] = ['queued', 'sending', 'sent', 'failed'];
const MS_PER_MINUTE = 60_000;
/** Serialises confirmations, so two administrators can't both send within 10 minutes. */
const CONFIRM_LOCK = 'announcements:confirm';

/**
 * Settings › Notifications › Announcements: one message to every active candidate, in-app
 * always and push or email when chosen. Needs notifications.announce and the
 * administrator's emailed code (same rules as the other sensitive actions); one every 10
 * minutes across all administrators; audited. The worker sends it in batches.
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
    @Inject(jwtConfig.KEY) private readonly jwtSettings: ConfigType<typeof jwtConfig>,
  ) {}

  async list(page: number, pageSize: number, now = new Date()): Promise<AnnouncementPage> {
    const where = { status: { in: [...SENT_STATUSES] } };
    const [rows, total, audience, nextAllowedAt] = await Promise.all([
      this.prisma.announcement.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { createdBy: { select: ADMIN_SELECT } },
      }),
      this.prisma.announcement.count({ where }),
      this.audience(),
      this.nextAllowedAt(now),
    ]);
    const deliveries = await this.deliveryCounts(rows.map((row) => row.id));
    return {
      items: rows.map((row) => this.view(row, deliveries)),
      total,
      page,
      pageSize,
      audience,
      pushAvailable: this.push.isAvailable(),
      nextAllowedAt: nextAllowedAt?.toISOString() ?? null,
    };
  }

  /** Saves the announcement waiting for the code, and emails the code to the administrator. */
  async start(
    admin: AuthenticatedAdministrator,
    input: NewAnnouncement,
    context: RequestContext,
  ): Promise<AnnouncementChallenge> {
    const now = new Date();
    const availableAt = await this.nextAllowedAt(now);
    if (availableAt) throw announcementTooSoon(availableAt);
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
    await this.sendCode(admin, code);
    await this.audit.recordSafely({
      action: AUDIT.announcementCodeSent,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { announcementId: row.id, push: row.push, email: row.email },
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
    await this.sendCode(admin, code);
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
    await this.markQueued(row.id, now);
    const audience = await this.audience();
    if (!(await this.producer.announcement({ announcementId: row.id }))) {
      await this.prisma.announcement.update({
        where: { id: row.id },
        data: { status: 'failed', confirmedAt: null },
      });
      throw queueUnavailable();
    }
    await this.audit.recordSafely({
      action: AUDIT.announcementSent,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: {
        announcementId: row.id,
        push: row.push,
        email: row.email,
        audience,
        titleLength: row.title.length,
        bodyLength: row.body.length,
      },
    });
    const saved = await this.prisma.announcement.findUniqueOrThrow({
      where: { id: row.id },
      include: { createdBy: { select: ADMIN_SELECT } },
    });
    return this.view(saved, new Map());
  }

  /** Under a lock: refuses when another announcement went out in the last 10 minutes. */
  private async markQueued(id: string, now: Date): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${CONFIRM_LOCK}))`;
      const latest = await tx.announcement.findFirst({
        where: { confirmedAt: { not: null } },
        orderBy: { confirmedAt: 'desc' },
        select: { confirmedAt: true },
      });
      const availableAt = nextAnnouncementAt(latest?.confirmedAt ?? null, now);
      if (availableAt) throw announcementTooSoon(availableAt);
      const { count } = await tx.announcement.updateMany({
        where: { id, status: 'awaiting-code' },
        data: { status: 'queued', confirmedAt: now },
      });
      if (count === 0) throw challengeExpired();
    });
  }

  private async nextAllowedAt(now: Date): Promise<Date | null> {
    const latest = await this.prisma.announcement.findFirst({
      where: { confirmedAt: { not: null } },
      orderBy: { confirmedAt: 'desc' },
      select: { confirmedAt: true },
    });
    return nextAnnouncementAt(latest?.confirmedAt ?? null, now);
  }

  private audience(): Promise<number> {
    return this.prisma.user.count({ where: { status: 'ACTIVE' } });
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
    row: Announcement & { createdBy: Parameters<typeof changedBy>[0] },
    deliveries: ReadonlyMap<string, AnnouncementCounts>,
  ): AnnouncementView {
    const counts = deliveries.get(row.id) ?? emptyCounts();
    return {
      id: row.id,
      title: row.title,
      body: row.body,
      push: row.push,
      email: row.email,
      status: row.status as AnnouncementStatus,
      createdAt: row.createdAt.toISOString(),
      sentAt: row.sentAt?.toISOString() ?? null,
      createdBy: changedBy(row.createdBy),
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

  private async sendCode(admin: AuthenticatedAdministrator, code: string): Promise<void> {
    const account = await this.prisma.administrator.findUnique({
      where: { id: admin.id },
      select: { firstName: true },
    });
    const message = await this.content.compose('staff.action-code', admin.email, {
      firstName: account?.firstName ?? 'there',
      code,
      action: 'sending an announcement to every candidate',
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

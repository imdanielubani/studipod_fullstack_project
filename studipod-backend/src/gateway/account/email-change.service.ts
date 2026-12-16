import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { generateOpaqueToken, hmacDigest } from '../../common/utils/secure-token';
import { jwtConfig } from '../../config/jwt.config';
import { PrismaService } from '../../database/prisma.service';
import { AuditOutcome, Prisma, UserStatus } from '../../database/prisma/generated/client';
import { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import { normaliseEmail } from '../candidate-auth/candidate-accounts.service';
import {
  candidateUnauthenticated,
  emailAlreadyRegistered,
} from '../candidate-auth/candidate-auth.errors';
import { AccountPasswordCheck } from './account-password-check';
import { AccountSettingsEmails } from './account-settings.emails';
import {
  ACCOUNT_AUDIT,
  ACCOUNT_RULES as RULES,
  ACCOUNT_SESSION_REVOKED_REASONS,
} from './account.constants';
import {
  emailChangeLinkInvalid,
  emailChangeNeedsPassword,
  emailChangeResendTooSoon,
  emailUnchanged,
  noEmailChange,
} from './account.errors';
import { forgetPushOfEndedSessions } from '../../modules/push-notifications/session-push-subscriptions';
import { pendingEmailView, type PendingEmailView } from './account-details.service';

const UNIQUE_VIOLATION = 'P2002';
const HOURS_IN_LINK = Math.round(RULES.emailChangeTtlMs / 3_600_000);

/** What opening the link did. */
export interface EmailChangedView {
  readonly email: string;
  /** Other devices that were logged out. */
  readonly sessionsEnded: number;
}

/**
 * Settings › Personal information › Change email. A single-use link (24 hours, stored only as
 * a digest) goes to the new address and a notice to the current one; the email changes only
 * when the link is opened. Accounts with a password confirm it. Accounts that only log in with
 * Google or Apple can't change their email until they set a password (the set-a-password link
 * goes to the current address, which proves it is theirs).
 */
@Injectable()
export class EmailChangeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: AccountPasswordCheck,
    private readonly emails: AccountSettingsEmails,
    private readonly audit: AuditLogService,
    @Inject(jwtConfig.KEY) private readonly config: ConfigType<typeof jwtConfig>,
  ) {}

  async request(
    userId: string,
    input: { readonly newEmail: string; readonly password?: string },
    now: Date = new Date(),
  ): Promise<PendingEmailView> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw candidateUnauthenticated();
    if (!user.passwordHash) throw emailChangeNeedsPassword();
    const newEmail = normaliseEmail(input.newEmail);
    if (newEmail === normaliseEmail(user.email)) throw emailUnchanged();
    await this.passwords.confirm(user.email, user.passwordHash, input.password);
    if (await this.prisma.user.findUnique({ where: { email: newEmail }, select: { id: true } })) {
      throw emailAlreadyRegistered();
    }

    const token = generateOpaqueToken();
    const record = {
      newEmail,
      tokenDigest: this.digest(token),
      expiresAt: new Date(now.getTime() + RULES.emailChangeTtlMs),
      sentAt: now,
      resendCount: 0,
    };
    const saved = await this.prisma.userEmailChange.upsert({
      where: { userId },
      create: { userId, ...record },
      update: record,
    });
    this.emails.emailChangeConfirm(user, newEmail, token, `${HOURS_IN_LINK} hours`);
    this.emails.emailChangeNotice(user, newEmail, now);
    await this.audit.recordSafely({
      action: ACCOUNT_AUDIT.emailChangeRequested,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId },
    });
    return pendingEmailView(saved) as PendingEmailView;
  }

  /** A new link (the old one stops working), once a minute and at most 5 times. */
  async resend(userId: string, now: Date = new Date()): Promise<PendingEmailView> {
    const change = await this.prisma.userEmailChange.findUnique({
      where: { userId },
      include: { user: true },
    });
    if (!change) throw noEmailChange();
    const availableAt = new Date(change.sentAt.getTime() + RULES.emailChangeResendCooldownMs);
    if (availableAt > now) throw emailChangeResendTooSoon(availableAt);
    if (change.resendCount >= RULES.emailChangeMaxResends) {
      throw emailChangeResendTooSoon(change.expiresAt);
    }
    const token = generateOpaqueToken();
    // Two resends at once: only the first wins.
    const { count } = await this.prisma.userEmailChange.updateMany({
      where: { userId, sentAt: change.sentAt },
      data: {
        tokenDigest: this.digest(token),
        sentAt: now,
        expiresAt: new Date(now.getTime() + RULES.emailChangeTtlMs),
        resendCount: { increment: 1 },
      },
    });
    if (count === 0) throw emailChangeResendTooSoon(availableAt);
    this.emails.emailChangeConfirm(change.user, change.newEmail, token, `${HOURS_IN_LINK} hours`);
    const saved = await this.prisma.userEmailChange.findUnique({ where: { userId } });
    return pendingEmailView(saved) as PendingEmailView;
  }

  async cancel(userId: string): Promise<void> {
    const { count } = await this.prisma.userEmailChange.deleteMany({ where: { userId } });
    if (count === 0) throw noEmailChange();
    await this.audit.recordSafely({
      action: ACCOUNT_AUDIT.emailChangeCancelled,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId },
    });
  }

  /**
   * Opening the link: uses it once, changes the email (it stays verified: the link proves the
   * new address), voids reset links sent to the old address and logs out every other device.
   * `signedIn` is the session that opened it: kept when it belongs to this account.
   */
  async confirm(
    token: string,
    signedIn: { readonly userId: string; readonly sessionId: string } | null,
    now: Date = new Date(),
  ): Promise<EmailChangedView> {
    const digest = this.digest(token);
    const change = await this.prisma.userEmailChange.findUnique({
      where: { tokenDigest: digest },
      include: { user: true },
    });
    if (!change || change.expiresAt <= now || change.user.status !== UserStatus.ACTIVE) {
      throw emailChangeLinkInvalid();
    }
    const { user, newEmail } = change;
    const keepSessionId = signedIn?.userId === user.id ? signedIn.sessionId : null;

    let sessionsEnded: number;
    try {
      sessionsEnded = await this.prisma.$transaction(async (tx) => {
        const used = await tx.userEmailChange.deleteMany({
          where: { userId: user.id, tokenDigest: digest, expiresAt: { gt: now } },
        });
        if (used.count === 0) throw emailChangeLinkInvalid();
        await tx.user.update({
          where: { id: user.id },
          data: { email: newEmail, emailVerifiedAt: user.emailVerifiedAt ?? now },
        });
        await tx.userPasswordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: now },
        });
        await tx.userEmailVerification.deleteMany({ where: { userId: user.id } });
        const ended = await tx.userSession.updateMany({
          where: {
            userId: user.id,
            revokedAt: null,
            ...(keepSessionId ? { id: { not: keepSessionId } } : {}),
          },
          data: { revokedAt: now, revokedReason: ACCOUNT_SESSION_REVOKED_REASONS.emailChanged },
        });
        await forgetPushOfEndedSessions(tx, user.id, { includeUnlinked: true });
        return ended.count;
      });
    } catch (error: unknown) {
      if (isUniqueViolation(error)) throw emailAlreadyRegistered();
      throw error;
    }

    await this.audit.recordSafely({
      action: ACCOUNT_AUDIT.emailChanged,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId: user.id, sessionsEnded },
    });
    return { email: newEmail, sessionsEnded };
  }

  private digest(token: string): string {
    return hmacDigest(this.config.candidate.refreshSecret, `email-change:${token}`);
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AuditOutcome } from '../../database/prisma/generated/client';
import { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import { PasswordHasher } from '../../modules/authentication/password/password-hasher.service';
import { CandidateAuthEmails } from '../candidate-auth/candidate-auth.emails';
import { candidateUnauthenticated } from '../candidate-auth/candidate-auth.errors';
import { forgetPushOfEndedSessions } from '../../modules/push-notifications/session-push-subscriptions';
import { AccountPasswordCheck } from './account-password-check';
import { ACCOUNT_AUDIT, ACCOUNT_SESSION_REVOKED_REASONS } from './account.constants';
import { noPassword, passwordReused } from './account.errors';

/** What changing the password did. */
export interface PasswordChangedView {
  readonly passwordChangedAt: string;
  /** Other devices that were logged out. */
  readonly sessionsEnded: number;
}

/**
 * Settings › Password & security › Change password. Needs the current password (wrong ones
 * count toward the 5-try pause); the new one follows the sign-up rule. This device stays
 * logged in, every other one is logged out, reset links stop working and a "password changed"
 * email is sent. Accounts without a password set one with the emailed reset link instead
 * (`POST /auth/password/forgot`), which proves they own the address.
 */
@Injectable()
export class AccountPasswordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly passwords: AccountPasswordCheck,
    private readonly emails: CandidateAuthEmails,
    private readonly audit: AuditLogService,
  ) {}

  async change(
    userId: string,
    sessionId: string,
    input: { readonly currentPassword: string; readonly newPassword: string },
    now: Date = new Date(),
  ): Promise<PasswordChangedView> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw candidateUnauthenticated();
    if (!user.passwordHash) throw noPassword();
    await this.passwords.confirm(user.email, user.passwordHash, input.currentPassword);
    if (input.newPassword === input.currentPassword) throw passwordReused();

    const passwordHash = await this.hasher.hash(input.newPassword);
    const sessionsEnded = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash, passwordChangedAt: now },
      });
      await tx.userPasswordResetToken.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: now },
      });
      const ended = await tx.userSession.updateMany({
        where: { userId, revokedAt: null, id: { not: sessionId } },
        data: { revokedAt: now, revokedReason: ACCOUNT_SESSION_REVOKED_REASONS.passwordChanged },
      });
      await forgetPushOfEndedSessions(tx, userId, { includeUnlinked: true });
      return ended.count;
    });

    this.emails.deliverLater(this.emails.passwordChangedInSettings(user, now));
    await this.audit.recordSafely({
      action: ACCOUNT_AUDIT.passwordChanged,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId, sessionsEnded },
    });
    return { passwordChangedAt: now.toISOString(), sessionsEnded };
  }
}

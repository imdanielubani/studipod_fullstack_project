import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../../common/utils/request-context';
import { PrismaService } from '../../../../database/prisma.service';
import {
  AdministratorsService,
  type AdministratorWithAccess,
} from '../../../admin/administrators/administrators.service';
import { AuditLogService, AuditOutcome } from '../../../admin/audit-logs/audit-log.service';
import { EmailService } from '../../../email/email.service';
import { PasswordHasher } from '../../password/password-hasher.service';
import { PasswordPolicy } from '../../password/password-policy.service';
import { ADMIN_AUTH_AUDIT, SESSION_REVOKED_REASONS } from '../admin-auth.constants';
import { AdminAuthEmails } from '../admin-auth.emails';
import { accountLocked, passwordPolicyViolation, unauthenticated } from '../admin-auth.errors';
import { AdminSessionService, type AuthenticatedAdministrator } from '../admin-session.service';
import { SignInLockoutService } from '../sign-in-lockout.service';
import { currentPasswordIncorrect } from './admin-account.errors';

/**
 * Change password while signed in. The current password is checked against the
 * same failure counter as sign-in, so 5 wrong guesses lock the account for 15
 * minutes whichever form they come from.
 */
@Injectable()
export class AdminPasswordChangeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly administrators: AdministratorsService,
    private readonly hasher: PasswordHasher,
    private readonly policy: PasswordPolicy,
    private readonly sessions: AdminSessionService,
    private readonly lockout: SignInLockoutService,
    private readonly audit: AuditLogService,
    private readonly email: EmailService,
    private readonly emails: AdminAuthEmails,
  ) {}

  async changePassword(
    current: AuthenticatedAdministrator,
    input: { currentPassword: string; newPassword: string },
    context: RequestContext,
  ): Promise<{ otherSessionsSignedOut: number }> {
    const administrator = await this.administrators.findById(current.id);
    if (!administrator) throw unauthenticated();
    const { account } = administrator;

    await this.verifyCurrentPassword(administrator, input.currentPassword, context);

    const violation = await this.policy.firstViolation(input.newPassword, account);
    if (violation) {
      await this.audit.recordSafely({
        action: ADMIN_AUTH_AUDIT.passwordRejected,
        outcome: AuditOutcome.FAILURE,
        administratorId: account.id,
        email: account.email,
        context,
        metadata: { rule: violation },
      });
      throw passwordPolicyViolation(violation);
    }

    const passwordHash = await this.hasher.hash(input.newPassword);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.administrator.update({
        where: { id: account.id },
        data: { passwordHash, passwordChangedAt: now },
      }),
      // Outstanding reset links and sign-in codes were issued for the old password.
      this.prisma.adminPasswordResetToken.updateMany({
        where: { administratorId: account.id, usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.adminSignInChallenge.updateMany({
        where: { administratorId: account.id, consumedAt: null },
        data: { consumedAt: now },
      }),
    ]);
    const otherSessionsSignedOut = await this.sessions.revokeAllSessions(
      account.id,
      SESSION_REVOKED_REASONS.passwordChanged,
      current.sessionId,
    );

    await this.audit.record({
      action: ADMIN_AUTH_AUDIT.passwordChanged,
      outcome: AuditOutcome.SUCCESS,
      administratorId: account.id,
      email: account.email,
      context,
      metadata: { method: 'change', otherSessionsSignedOut },
    });
    this.email.sendInBackground(await this.emails.passwordChanged(account, now, 'other-devices'));
    return { otherSessionsSignedOut };
  }

  private async verifyCurrentPassword(
    { account }: AdministratorWithAccess,
    password: string,
    context: RequestContext,
  ): Promise<void> {
    const reservation = await this.lockout.reserveAttempt(account.email);
    if (!reservation.allowed) throw accountLocked(reservation.lockedUntil);

    const matches = account.passwordHash
      ? await this.hasher.verify(account.passwordHash, password)
      : await this.hasher.verifyAgainstDummy(password);
    if (matches) {
      await this.lockout.clearFailures(account.email);
      return;
    }

    const outcome = await this.lockout.registerFailure(account.email, reservation.attempt);
    await this.audit.recordSafely({
      action: ADMIN_AUTH_AUDIT.passwordChangeFailed,
      outcome: AuditOutcome.FAILURE,
      administratorId: account.id,
      email: account.email,
      context,
      metadata: outcome.locked
        ? { lockedUntil: outcome.lockedUntil.toISOString() }
        : { attemptsRemaining: outcome.attemptsRemaining },
    });
    throw outcome.locked
      ? accountLocked(outcome.lockedUntil)
      : currentPasswordIncorrect(outcome.attemptsRemaining);
  }
}

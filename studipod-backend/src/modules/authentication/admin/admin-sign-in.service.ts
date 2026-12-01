import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { RequestContext } from '../../../common/utils/request-context';
import { digestsMatch, generateNumericCode, hmacDigest } from '../../../common/utils/secure-token';
import { jwtConfig } from '../../../config/jwt.config';
import { PrismaService } from '../../../database/prisma.service';
import {
  AdministratorStatus,
  type AdminSignInChallenge,
} from '../../../database/prisma/generated/client';
import {
  AdministratorsService,
  canUseConsole,
  type AdministratorWithAccess,
} from '../../admin/administrators/administrators.service';
import { AuditLogService, AuditOutcome } from '../../admin/audit-logs/audit-log.service';
import { EmailService } from '../../email/email.service';
import { PasswordHasher } from '../password/password-hasher.service';
import { AdminAccessRequestService } from './admin-access-request.service';
import { ADMIN_AUTH_AUDIT, ADMIN_AUTH_RULES } from './admin-auth.constants';
import { AdminAuthEmails } from './admin-auth.emails';
import {
  accessDenied,
  accountLocked,
  challengeExpired,
  codeExpired,
  codeIncorrect,
  invalidCredentials,
  resendTooSoon,
  tooManyRequests,
} from './admin-auth.errors';
import { AdminSessionService, type IssuedSession } from './admin-session.service';
import { SignInLockoutService } from './sign-in-lockout.service';

/** Returned after a correct password; the client then asks for the emailed code. */
export interface SignInChallengeView {
  readonly challengeId: string;
  readonly maskedEmail: string;
  readonly codeExpiresAt: string;
  readonly resendAvailableAt: string;
}

export type CodeResentView = Pick<SignInChallengeView, 'codeExpiresAt' | 'resendAvailableAt'>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MS_PER_MINUTE = 60_000;

/** "daniel.ubani@studipod.com" → "d••••@studipod.com" (same as the dashboard). */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) return '••••';
  return `${email.charAt(0)}••••${email.slice(at)}`;
}

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Two-step administrator sign-in: password, then a 6-digit code sent to the
 * work email. Every attempt is counted before it is checked, so parallel
 * requests cannot exceed the limits. Every outcome is written to the audit log.
 */
@Injectable()
export class AdminSignInService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly administrators: AdministratorsService,
    private readonly hasher: PasswordHasher,
    private readonly lockout: SignInLockoutService,
    private readonly sessions: AdminSessionService,
    private readonly accessRequests: AdminAccessRequestService,
    private readonly audit: AuditLogService,
    private readonly email: EmailService,
    private readonly emails: AdminAuthEmails,
    @Inject(jwtConfig.KEY) private readonly jwtSettings: ConfigType<typeof jwtConfig>,
  ) {}

  async signIn(
    input: { email: string; password: string },
    context: RequestContext,
  ): Promise<SignInChallengeView> {
    const email = normaliseEmail(input.email);
    const reservation = await this.lockout.reserveAttempt(email);
    if (!reservation.allowed) {
      await this.audit.recordSafely({
        action: ADMIN_AUTH_AUDIT.signInLocked,
        outcome: AuditOutcome.FAILURE,
        email,
        context,
        metadata: { lockedUntil: reservation.lockedUntil.toISOString() },
      });
      throw accountLocked(reservation.lockedUntil);
    }

    const administrator = await this.administrators.findByEmail(email);
    const passwordHash = administrator?.account.passwordHash;
    const passwordMatches = passwordHash
      ? await this.hasher.verify(passwordHash, input.password)
      : await this.hasher.verifyAgainstDummy(input.password);

    if (!administrator || !passwordHash || !passwordMatches) {
      throw await this.failedPassword(email, reservation.attempt, administrator, context);
    }

    await this.lockout.clearFailures(email);
    if (this.hasher.needsRehash(passwordHash)) {
      await this.prisma.administrator.update({
        where: { id: administrator.account.id },
        data: { passwordHash: await this.hasher.hash(input.password) },
      });
    }
    if (!canUseConsole(administrator)) {
      throw await this.deny(administrator, context);
    }
    if (!(await this.lockout.allowChallenge(administrator.account.id))) {
      await this.audit.recordSafely({
        action: ADMIN_AUTH_AUDIT.challengeLimited,
        outcome: AuditOutcome.FAILURE,
        administratorId: administrator.account.id,
        email,
        context,
      });
      throw tooManyRequests();
    }
    return this.createChallenge(administrator, context);
  }

  async verifyCode(
    input: { challengeId: string; code: string },
    context: RequestContext,
  ): Promise<IssuedSession> {
    const challenge = await this.openChallenge(input.challengeId, context);
    const administrator = await this.usableAdministrator(challenge);
    if (challenge.codeExpiresAt <= new Date()) {
      await this.recordCodeProblem(administrator, 'CODE_EXPIRED', context);
      throw codeExpired();
    }

    // Spend the attempt before comparing: parallel guesses cannot exceed the budget.
    const attemptsRemaining = await this.spendCodeAttempt(challenge.id);
    if (attemptsRemaining === null) throw challengeExpired();

    if (!digestsMatch(challenge.codeDigest, this.codeDigest(challenge.id, input.code))) {
      await this.audit.recordSafely({
        action: ADMIN_AUTH_AUDIT.codeFailed,
        outcome: AuditOutcome.FAILURE,
        administratorId: administrator.account.id,
        email: administrator.account.email,
        context,
        metadata: { attemptsRemaining },
      });
      throw codeIncorrect(attemptsRemaining);
    }

    const { count } = await this.prisma.adminSignInChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (count === 0) throw challengeExpired();

    const issued = await this.sessions.start(administrator, context);
    const now = new Date();
    await this.prisma.administrator.update({
      where: { id: administrator.account.id },
      data: { lastSignInAt: now, lastActiveAt: now },
    });
    await this.audit.recordSafely({
      action: ADMIN_AUTH_AUDIT.signedIn,
      outcome: AuditOutcome.SUCCESS,
      administratorId: administrator.account.id,
      email: administrator.account.email,
      context,
    });
    return issued;
  }

  async resendCode(
    input: { challengeId: string },
    context: RequestContext,
  ): Promise<CodeResentView> {
    const challenge = await this.openChallenge(input.challengeId, context);
    const administrator = await this.usableAdministrator(challenge);
    const now = new Date();
    if (challenge.resendAvailableAt > now) throw resendTooSoon(challenge.resendAvailableAt);
    if (challenge.resendCount >= ADMIN_AUTH_RULES.maxResends) throw tooManyRequests();

    const code = generateNumericCode(ADMIN_AUTH_RULES.codeLength);
    const codeExpiresAt = new Date(now.getTime() + ADMIN_AUTH_RULES.codeTtlMs);
    const resendAvailableAt = new Date(now.getTime() + ADMIN_AUTH_RULES.resendCooldownMs);
    // Conditional update: two resends racing cannot both succeed. The attempt
    // budget is not refilled, so resending does not buy extra guesses.
    const { count } = await this.prisma.adminSignInChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null, resendCount: challenge.resendCount },
      data: {
        codeDigest: this.codeDigest(challenge.id, code),
        codeExpiresAt,
        resendAvailableAt,
        resendCount: { increment: 1 },
      },
    });
    if (count === 0) throw resendTooSoon(resendAvailableAt);

    await this.sendCode(administrator, code);
    await this.audit.recordSafely({
      action: ADMIN_AUTH_AUDIT.codeResent,
      outcome: AuditOutcome.SUCCESS,
      administratorId: administrator.account.id,
      email: administrator.account.email,
      context,
    });
    return {
      codeExpiresAt: codeExpiresAt.toISOString(),
      resendAvailableAt: resendAvailableAt.toISOString(),
    };
  }

  private async createChallenge(
    administrator: AdministratorWithAccess,
    context: RequestContext,
  ): Promise<SignInChallengeView> {
    const { account } = administrator;
    const now = new Date();
    const code = generateNumericCode(ADMIN_AUTH_RULES.codeLength);
    const codeExpiresAt = new Date(now.getTime() + ADMIN_AUTH_RULES.codeTtlMs);
    const resendAvailableAt = new Date(now.getTime() + ADMIN_AUTH_RULES.resendCooldownMs);

    const challenge = await this.prisma.$transaction(async (tx) => {
      // Only the newest challenge works: earlier codes stop working.
      await tx.adminSignInChallenge.updateMany({
        where: { administratorId: account.id, consumedAt: null },
        data: { consumedAt: now },
      });
      const created = await tx.adminSignInChallenge.create({
        data: {
          administratorId: account.id,
          codeDigest: 'pending',
          codeExpiresAt,
          resendAvailableAt,
          attemptsRemaining: ADMIN_AUTH_RULES.maxCodeAttempts,
          expiresAt: new Date(now.getTime() + ADMIN_AUTH_RULES.challengeTtlMs),
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
      });
      // The digest binds the code to this challenge ID.
      return tx.adminSignInChallenge.update({
        where: { id: created.id },
        data: { codeDigest: this.codeDigest(created.id, code) },
      });
    });

    await this.sendCode(administrator, code);
    await this.audit.recordSafely({
      action: ADMIN_AUTH_AUDIT.codeSent,
      outcome: AuditOutcome.SUCCESS,
      administratorId: account.id,
      email: account.email,
      context,
    });
    return {
      challengeId: challenge.id,
      maskedEmail: maskEmail(account.email),
      codeExpiresAt: codeExpiresAt.toISOString(),
      resendAvailableAt: resendAvailableAt.toISOString(),
    };
  }

  /** A challenge that can still be used, or CHALLENGE_EXPIRED. */
  private async openChallenge(
    challengeId: string,
    context: RequestContext,
  ): Promise<AdminSignInChallenge> {
    const challenge = UUID_PATTERN.test(challengeId)
      ? await this.prisma.adminSignInChallenge.findUnique({ where: { id: challengeId } })
      : null;
    if (
      !challenge ||
      challenge.consumedAt ||
      challenge.expiresAt <= new Date() ||
      challenge.attemptsRemaining <= 0
    ) {
      await this.audit.recordSafely({
        action: ADMIN_AUTH_AUDIT.challengeRejected,
        outcome: AuditOutcome.FAILURE,
        administratorId: challenge?.administratorId ?? null,
        context,
      });
      throw challengeExpired();
    }
    return challenge;
  }

  /** The challenge's administrator, if they may still sign in (not locked, still has access). */
  private async usableAdministrator(
    challenge: AdminSignInChallenge,
  ): Promise<AdministratorWithAccess> {
    const administrator = await this.administrators.findById(challenge.administratorId);
    if (!administrator || !canUseConsole(administrator)) throw challengeExpired();
    const lockedUntil = await this.lockout.lockedUntil(administrator.account.email);
    if (lockedUntil) throw accountLocked(lockedUntil);
    return administrator;
  }

  /** Atomically spends one code attempt. Returns what is left, or null if none was available. */
  private async spendCodeAttempt(challengeId: string): Promise<number | null> {
    const rows = await this.prisma.$queryRaw<{ attempts_remaining: number }[]>`
      UPDATE admin_sign_in_challenges
      SET attempts_remaining = attempts_remaining - 1, updated_at = now()
      WHERE id = ${challengeId}::uuid AND consumed_at IS NULL AND attempts_remaining > 0
      RETURNING attempts_remaining`;
    return rows[0]?.attempts_remaining ?? null;
  }

  private async failedPassword(
    email: string,
    attempt: number,
    administrator: AdministratorWithAccess | null,
    context: RequestContext,
  ): Promise<Error> {
    const outcome = await this.lockout.registerFailure(email, attempt);
    const administratorId = administrator?.account.id ?? null;
    if (!outcome.locked) {
      await this.audit.recordSafely({
        action: ADMIN_AUTH_AUDIT.signInFailed,
        outcome: AuditOutcome.FAILURE,
        administratorId,
        email,
        context,
        metadata: { attemptsRemaining: outcome.attemptsRemaining },
      });
      return invalidCredentials(outcome.attemptsRemaining);
    }

    await this.audit.recordSafely({
      action: ADMIN_AUTH_AUDIT.signInLocked,
      outcome: AuditOutcome.FAILURE,
      administratorId,
      email,
      context,
      metadata: { lockedUntil: outcome.lockedUntil.toISOString(), newlyLocked: true },
    });
    if (administrator && (await this.lockout.claimLockAlert(email))) {
      const superAdmins = await this.administrators.findActiveSuperAdmins();
      for (const recipient of superAdmins) {
        this.email.sendInBackground(
          await this.emails.accountLockedAlert(recipient, {
            email,
            lockedUntil: outcome.lockedUntil,
            ipAddress: context.ipAddress,
          }),
        );
      }
    }
    return accountLocked(outcome.lockedUntil);
  }

  private async deny(
    administrator: AdministratorWithAccess,
    context: RequestContext,
  ): Promise<Error> {
    const { account } = administrator;
    // Disabled accounts cannot ask for access; staff with no role can.
    const canRequest = account.status === AdministratorStatus.ACTIVE;
    const accessRequestToken = canRequest ? await this.accessRequests.issueToken(account.id) : null;
    await this.audit.recordSafely({
      action: ADMIN_AUTH_AUDIT.signInDenied,
      outcome: AuditOutcome.FAILURE,
      administratorId: account.id,
      email: account.email,
      context,
      metadata: { reason: 'NO_ADMIN_ROLE', status: account.status },
    });
    return accessDenied({
      reason: 'NO_ADMIN_ROLE',
      email: account.email,
      attemptedAt: new Date(),
      accessRequestToken,
    });
  }

  private recordCodeProblem(
    administrator: AdministratorWithAccess,
    reason: string,
    context: RequestContext,
  ): Promise<void> {
    return this.audit.recordSafely({
      action: ADMIN_AUTH_AUDIT.codeFailed,
      outcome: AuditOutcome.FAILURE,
      administratorId: administrator.account.id,
      email: administrator.account.email,
      context,
      metadata: { reason },
    });
  }

  /** Renders now (fast), sends in the background. */
  private async sendCode(administrator: AdministratorWithAccess, code: string): Promise<void> {
    this.email.sendInBackground(
      await this.emails.signInCode(
        administrator.account,
        code,
        ADMIN_AUTH_RULES.codeTtlMs / MS_PER_MINUTE,
      ),
    );
  }

  private codeDigest(challengeId: string, code: string): string {
    return hmacDigest(this.jwtSettings.admin.refreshSecret, `sign-in-code:${challengeId}:${code}`);
  }
}

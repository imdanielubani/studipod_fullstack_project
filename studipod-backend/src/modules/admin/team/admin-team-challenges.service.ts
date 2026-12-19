import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { RequestContext } from '../../../common/utils/request-context';
import { digestsMatch, generateNumericCode, hmacDigest } from '../../../common/utils/secure-token';
import { jwtConfig } from '../../../config/jwt.config';
import { PrismaService } from '../../../database/prisma.service';
import type {
  AdminTeamChallenge,
  AdminTeamChallengePurpose,
  Prisma,
} from '../../../database/prisma/generated/client';
import { isUuid } from '../../authentication/admin/account/uuid';
import { accountLocked } from '../../authentication/admin/admin-auth.errors';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { maskEmail as maskAdminEmail } from '../../authentication/admin/admin-sign-in.service';
import { SignInLockoutService } from '../../authentication/admin/sign-in-lockout.service';
import { EmailContentService } from '../../email/email-content.service';
import { EmailService } from '../../email/email.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import {
  challengeExpired,
  codeExpired,
  codeIncorrect,
  resendTooSoon,
} from '../users/admin-users.errors';
import { TEAM_AUDIT as AUDIT, TEAM_RULES as RULES } from './admin-team.constants';

export interface TeamChallengeView {
  readonly challengeId: string;
  /** The administrator's own email, masked. */
  readonly maskedEmail: string;
  readonly codeExpiresAt: string;
  readonly resendAvailableAt: string;
}

const MS_PER_MINUTE = 60_000;

/**
 * Emailed 6-digit codes for changes in Admin users and Roles & permissions: inviting,
 * changing a role, suspending, reactivating, removing, editing and deleting roles. Only the
 * newest code works, a resend waits a minute, and too many wrong codes lock the
 * administrator out (and sign them out everywhere).
 */
@Injectable()
export class AdminTeamChallengesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly lockout: SignInLockoutService,
    private readonly mailer: EmailService,
    private readonly content: EmailContentService,
    @Inject(jwtConfig.KEY) private readonly jwtSettings: ConfigType<typeof jwtConfig>,
  ) {}

  async start(
    admin: AuthenticatedAdministrator,
    purpose: AdminTeamChallengePurpose,
    payload: Prisma.InputJsonObject,
    phrase: string,
    context: RequestContext,
  ): Promise<TeamChallengeView> {
    const lockedUntil = await this.lockout.lockedUntil(admin.email);
    if (lockedUntil) throw accountLocked(lockedUntil);
    const now = new Date();
    const code = generateNumericCode(RULES.codeLength);
    const codeExpiresAt = new Date(now.getTime() + RULES.codeTtlMs);
    const resendAvailableAt = new Date(now.getTime() + RULES.resendCooldownMs);
    const challenge = await this.prisma.$transaction(async (tx) => {
      await tx.adminTeamChallenge.updateMany({
        where: { administratorId: admin.id, consumedAt: null },
        data: { consumedAt: now },
      });
      const created = await tx.adminTeamChallenge.create({
        data: {
          administratorId: admin.id,
          purpose,
          payload: { ...payload, phrase },
          codeDigest: 'pending',
          codeExpiresAt,
          resendAvailableAt,
          attemptsRemaining: RULES.maxCodeAttempts,
          expiresAt: new Date(now.getTime() + RULES.challengeTtlMs),
        },
      });
      return tx.adminTeamChallenge.update({
        where: { id: created.id },
        data: { codeDigest: this.codeDigest(created.id, code) },
      });
    });
    await this.sendCode(admin, code, phrase);
    await this.audit.recordSafely({
      action: AUDIT.codeSent,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { purpose },
    });
    return this.view(admin, challenge);
  }

  async resend(admin: AuthenticatedAdministrator, challengeId: string): Promise<TeamChallengeView> {
    const challenge = await this.open(admin, challengeId);
    const now = new Date();
    if (challenge.resendAvailableAt > now) throw resendTooSoon(challenge.resendAvailableAt);
    if (challenge.resendCount >= RULES.maxResends) throw challengeExpired();
    const code = generateNumericCode(RULES.codeLength);
    const codeExpiresAt = new Date(now.getTime() + RULES.codeTtlMs);
    const resendAvailableAt = new Date(now.getTime() + RULES.resendCooldownMs);
    const { count } = await this.prisma.adminTeamChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null, resendCount: challenge.resendCount },
      data: {
        codeDigest: this.codeDigest(challenge.id, code),
        codeExpiresAt,
        resendAvailableAt,
        resendCount: { increment: 1 },
      },
    });
    if (count === 0) throw resendTooSoon(resendAvailableAt);
    await this.sendCode(admin, code, phraseOf(challenge));
    return this.view(admin, { ...challenge, codeExpiresAt, resendAvailableAt });
  }

  /** Checks the code and uses up the challenge. Returns it for the caller to carry out. */
  async verify(
    admin: AuthenticatedAdministrator,
    challengeId: string,
    code: string,
    context: RequestContext,
  ): Promise<AdminTeamChallenge> {
    const challenge = await this.open(admin, challengeId);
    const now = new Date();
    if (challenge.codeExpiresAt <= now) throw codeExpired();
    const left = await this.spendAttempt(challenge.id);
    if (left === null) throw challengeExpired();
    if (!digestsMatch(challenge.codeDigest, this.codeDigest(challenge.id, code))) {
      await this.audit.recordSafely({
        action: AUDIT.codeFailed,
        outcome: AuditOutcome.FAILURE,
        administratorId: admin.id,
        email: admin.email,
        context,
        metadata: { purpose: challenge.purpose, attemptsRemaining: left },
      });
      if (left > 0) throw codeIncorrect(left);
      const lockedUntil = await this.lockout.lockNow(admin.email);
      await this.prisma.adminSession.updateMany({
        where: { administratorId: admin.id, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'confirmation-code-locked' },
      });
      throw accountLocked(lockedUntil);
    }
    const { count } = await this.prisma.adminTeamChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (count === 0) throw challengeExpired();
    return challenge;
  }

  private async open(
    admin: AuthenticatedAdministrator,
    challengeId: string,
  ): Promise<AdminTeamChallenge> {
    const challenge = isUuid(challengeId)
      ? await this.prisma.adminTeamChallenge.findUnique({ where: { id: challengeId } })
      : null;
    if (
      !challenge ||
      challenge.administratorId !== admin.id ||
      challenge.consumedAt ||
      challenge.expiresAt <= new Date() ||
      challenge.attemptsRemaining <= 0
    ) {
      throw challengeExpired();
    }
    const lockedUntil = await this.lockout.lockedUntil(admin.email);
    if (lockedUntil) throw accountLocked(lockedUntil);
    return challenge;
  }

  private async spendAttempt(challengeId: string): Promise<number | null> {
    const rows = await this.prisma.$queryRaw<{ attempts_remaining: number }[]>`
      UPDATE admin_team_challenges
      SET attempts_remaining = attempts_remaining - 1, updated_at = now()
      WHERE id = ${challengeId}::uuid AND consumed_at IS NULL AND attempts_remaining > 0
      RETURNING attempts_remaining`;
    return rows[0]?.attempts_remaining ?? null;
  }

  private async sendCode(
    admin: AuthenticatedAdministrator,
    code: string,
    phrase: string,
  ): Promise<void> {
    const account = await this.prisma.administrator.findUnique({
      where: { id: admin.id },
      select: { firstName: true },
    });
    const message = await this.content.compose('staff.action-code', admin.email, {
      firstName: account?.firstName ?? 'there',
      code,
      action: phrase,
      minutes: String(RULES.codeTtlMs / MS_PER_MINUTE),
    });
    this.mailer.sendInBackground(message);
  }

  private view(
    admin: AuthenticatedAdministrator,
    challenge: Pick<AdminTeamChallenge, 'id' | 'codeExpiresAt' | 'resendAvailableAt'>,
  ): TeamChallengeView {
    return {
      challengeId: challenge.id,
      maskedEmail: maskAdminEmail(admin.email),
      codeExpiresAt: challenge.codeExpiresAt.toISOString(),
      resendAvailableAt: challenge.resendAvailableAt.toISOString(),
    };
  }

  private codeDigest(challengeId: string, code: string): string {
    return hmacDigest(this.jwtSettings.admin.refreshSecret, `team-code:${challengeId}:${code}`);
  }
}

function phraseOf(challenge: AdminTeamChallenge): string {
  const payload = challenge.payload as { phrase?: unknown } | null;
  return typeof payload?.phrase === 'string' ? payload.phrase : 'a team change';
}

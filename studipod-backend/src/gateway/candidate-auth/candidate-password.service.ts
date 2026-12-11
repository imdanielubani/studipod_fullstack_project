import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { generateOpaqueToken, hmacDigest } from '../../common/utils/secure-token';
import { jwtConfig } from '../../config/jwt.config';
import { PrismaService } from '../../database/prisma.service';
import { UserStatus } from '../../database/prisma/generated/client';
import { PasswordHasher } from '../../modules/authentication/password/password-hasher.service';
import {
  CANDIDATE_AUTH_RULES as RULES,
  CANDIDATE_SESSION_REVOKED_REASONS,
} from './candidate-auth.constants';
import { CandidateAuthEmails } from './candidate-auth.emails';
import { resetLinkInvalid } from './candidate-auth.errors';
import { normaliseEmail } from './candidate-accounts.service';
import { CandidateLoginLockout } from './candidate-login-lockout.service';
import { CandidateSessionService } from './candidate-session.service';

/**
 * Forgotten passwords: a single-use emailed link (10 minutes), stored only as a digest.
 * The request answers the same whether or not the email has an account.
 */
@Injectable()
export class CandidatePasswordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly sessions: CandidateSessionService,
    private readonly lockout: CandidateLoginLockout,
    private readonly emails: CandidateAuthEmails,
    @Inject(jwtConfig.KEY) private readonly config: ConfigType<typeof jwtConfig>,
  ) {}

  /** Always resolves. Emails a link only to an active account, at most 3 per hour. */
  async requestReset(rawEmail: string): Promise<void> {
    const email = normaliseEmail(rawEmail);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== UserStatus.ACTIVE) return;
    if (!(await this.lockout.allowResetEmail(email))) return;

    const token = generateOpaqueToken();
    await this.prisma.userPasswordResetToken.create({
      data: {
        userId: user.id,
        tokenDigest: this.digest(token),
        expiresAt: new Date(Date.now() + RULES.resetLinkTtlMs),
      },
    });
    this.emails.deliverLater(this.emails.passwordReset(user, token));
  }

  /** The account email for a valid, unused link (shown on the Reset password screen). */
  async validate(token: string): Promise<{ email: string }> {
    const record = await this.prisma.userPasswordResetToken.findUnique({
      where: { tokenDigest: this.digest(token) },
      include: { user: true },
    });
    if (!record || record.usedAt || record.expiresAt <= new Date()) throw resetLinkInvalid();
    if (record.user.status !== UserStatus.ACTIVE) throw resetLinkInvalid();
    return { email: record.user.email };
  }

  /**
   * Uses the link once (atomically), sets the new password, voids every other link and
   * the log-in pause, and by default logs out every device.
   */
  async reset(token: string, password: string, logOutOtherDevices: boolean): Promise<void> {
    const now = new Date();
    const digest = this.digest(token);
    const record = await this.prisma.userPasswordResetToken.findUnique({
      where: { tokenDigest: digest },
      include: { user: true },
    });
    if (!record || record.user.status !== UserStatus.ACTIVE) throw resetLinkInvalid();
    const passwordHash = await this.hasher.hash(password);

    const used = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.userPasswordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (count === 0) return false;
      await tx.user.update({
        where: { id: record.userId },
        // Opening the emailed link proves the candidate owns the address.
        data: {
          passwordHash,
          passwordChangedAt: now,
          ...(record.user.emailVerifiedAt ? {} : { emailVerifiedAt: now }),
        },
      });
      await tx.userPasswordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: now },
      });
      if (!record.user.emailVerifiedAt) {
        await tx.userEmailVerification.deleteMany({ where: { userId: record.userId } });
      }
      return true;
    });
    if (!used) throw resetLinkInvalid();

    await this.lockout.clearFailures(normaliseEmail(record.user.email));
    // An email never verified may have been registered by someone else (squatting): the
    // owner proves the address with this link, so every earlier session ends regardless.
    const logOutEverywhere = logOutOtherDevices || record.user.emailVerifiedAt === null;
    if (logOutEverywhere) {
      await this.sessions.revokeAllSessions(
        record.userId,
        CANDIDATE_SESSION_REVOKED_REASONS.passwordReset,
      );
    }
    this.emails.deliverLater(this.emails.passwordChanged(record.user, now, logOutEverywhere));
  }

  private digest(token: string): string {
    return hmacDigest(this.config.candidate.refreshSecret, `reset:${token}`);
  }
}

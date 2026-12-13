import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { digestsMatch, generateNumericCode, hmacDigest } from '../../common/utils/secure-token';
import { jwtConfig } from '../../config/jwt.config';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma, User } from '../../database/prisma/generated/client';
import { CANDIDATE_AUTH_RULES as RULES } from './candidate-auth.constants';
import { CandidateAuthEmails } from './candidate-auth.emails';
import {
  candidateUnauthenticated,
  codeAttemptsExceeded,
  codeIncorrect,
  emailAlreadyVerified,
  resendTooSoon,
} from './candidate-auth.errors';
import { candidateView, type CandidateView } from './candidate-session.service';

export interface VerificationChallengeView {
  /** When the next "resend" is allowed (60 seconds after each send). */
  readonly resendAvailableAt: string;
}

/**
 * Email verification: one 6-digit code per unverified account (valid 24 hours), stored
 * only as a digest. 5 wrong codes lock the code for 10 minutes; a resend never lifts
 * that lock, so resending cannot be used to keep guessing.
 */
@Injectable()
export class CandidateEmailVerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emails: CandidateAuthEmails,
    @Inject(jwtConfig.KEY) private readonly config: ConfigType<typeof jwtConfig>,
  ) {}

  /**
   * Creates the first code inside the sign-up transaction. The caller sends it with
   * `send` once the transaction has committed.
   */
  async createFirstCode(tx: Prisma.TransactionClient, userId: string, now: Date): Promise<string> {
    const code = generateNumericCode(RULES.verificationCodeLength);
    await tx.userEmailVerification.create({
      data: { userId, ...this.codeData(userId, code, now) },
    });
    return code;
  }

  /** Emails a code without delaying the response; failures are logged by EmailService. */
  send(user: Pick<User, 'email' | 'firstName'>, code: string): void {
    this.emails.deliverLater(this.emails.verificationCode(user, code));
  }

  async verify(userId: string, code: string): Promise<CandidateView> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { emailVerification: true },
    });
    if (!user) throw candidateUnauthenticated();
    if (user.emailVerifiedAt) return candidateView(user);

    const challenge = user.emailVerification;
    const now = new Date();
    if (!challenge || challenge.expiresAt <= now) {
      throw codeIncorrect(RULES.maxVerificationAttempts, 'EXPIRED');
    }

    // Count the attempt before checking it, so a burst of parallel guesses still gets
    // no more than the allowed number of comparisons.
    const reserved = await this.prisma.userEmailVerification.updateMany({
      where: {
        userId,
        failedAttempts: { lt: RULES.maxVerificationAttempts },
        OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
      },
      data: { failedAttempts: { increment: 1 } },
    });
    if (reserved.count === 0) throw await this.lock(userId, now);

    if (!digestsMatch(challenge.codeDigest, this.digest(userId, code))) {
      const current = await this.prisma.userEmailVerification.findUnique({ where: { userId } });
      const attempts = current?.failedAttempts ?? RULES.maxVerificationAttempts;
      if (attempts >= RULES.maxVerificationAttempts) throw await this.lock(userId, now);
      throw codeIncorrect(RULES.maxVerificationAttempts - attempts, 'INCORRECT');
    }

    // Only the request that moves the account from unverified to verified sends the
    // "email verified" email, so two parallel correct codes still send it once.
    const [{ count: newlyVerified }] = await this.prisma.$transaction([
      this.prisma.user.updateMany({
        where: { id: userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: now },
      }),
      this.prisma.userEmailVerification.deleteMany({ where: { userId } }),
    ]);
    const verified = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (newlyVerified > 0) this.sendVerified(verified);
    return candidateView(verified);
  }

  /** The one-time "email verified" email, without delaying the response. */
  sendVerified(user: Pick<User, 'email' | 'firstName' | 'onboardingCompletedAt'>): void {
    this.emails.deliverLater(this.emails.accountVerified(user));
  }

  /**
   * A new code for a reminder, inside the caller's transaction, under the same rules as
   * "resend": valid 24 hours, it replaces the old code, wrong-code counts and any lock are
   * kept, and it is refused (null) while the 60-second resend cooldown runs.
   */
  async issueCode(tx: Prisma.TransactionClient, userId: string, now: Date): Promise<string | null> {
    const code = generateNumericCode(RULES.verificationCodeLength);
    const data = this.codeData(userId, code, now);
    const { count } = await tx.userEmailVerification.updateMany({
      where: { userId, sentAt: { lte: this.cooldownStart(now) } },
      data,
    });
    if (count > 0) return code;
    const existing = await tx.userEmailVerification.findUnique({
      where: { userId },
      select: { userId: true },
    });
    if (existing) return null;
    await tx.userEmailVerification.create({ data: { userId, ...data } });
    return code;
  }

  async resend(userId: string): Promise<VerificationChallengeView> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { emailVerification: true },
    });
    if (!user) throw candidateUnauthenticated();
    if (user.emailVerifiedAt) throw emailAlreadyVerified();

    const now = new Date();
    const code = generateNumericCode(RULES.verificationCodeLength);
    const data = this.codeData(userId, code, now);
    const existing = user.emailVerification;
    if (existing) {
      // Only one resend per cooldown, even under parallel requests. Wrong-code counts and
      // any lock are kept: a new code does not mean new guesses.
      const { count } = await this.prisma.userEmailVerification.updateMany({
        where: { userId, sentAt: { lte: this.cooldownStart(now) } },
        data,
      });
      if (count === 0) throw resendTooSoon(this.nextResendAt(existing.sentAt));
    } else {
      await this.prisma.userEmailVerification.create({ data: { userId, ...data } });
    }
    this.send(user, code);
    return { resendAvailableAt: this.nextResendAt(now).toISOString() };
  }

  /**
   * Too many wrong codes: starts the 10-minute lock (or reports the one already running)
   * and resets the count for after it.
   */
  private async lock(userId: string, now: Date): Promise<Error> {
    const current = await this.prisma.userEmailVerification.findUnique({ where: { userId } });
    if (current?.lockedUntil && current.lockedUntil > now) {
      return codeAttemptsExceeded(current.lockedUntil);
    }
    const lockedUntil = new Date(now.getTime() + RULES.verificationLockMs);
    await this.prisma.userEmailVerification.updateMany({
      where: { userId },
      data: { lockedUntil, failedAttempts: 0 },
    });
    return codeAttemptsExceeded(lockedUntil);
  }

  private codeData(userId: string, code: string, now: Date) {
    return {
      codeDigest: this.digest(userId, code),
      expiresAt: new Date(now.getTime() + RULES.verificationCodeTtlMs),
      sentAt: now,
    };
  }

  private cooldownStart(now: Date): Date {
    return new Date(now.getTime() - RULES.verificationResendCooldownMs);
  }

  private nextResendAt(sentAt: Date): Date {
    return new Date(sentAt.getTime() + RULES.verificationResendCooldownMs);
  }

  private digest(userId: string, code: string): string {
    return hmacDigest(this.config.candidate.refreshSecret, `verify:${userId}:${code}`);
  }
}

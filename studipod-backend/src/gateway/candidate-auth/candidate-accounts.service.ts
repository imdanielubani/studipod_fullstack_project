import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../common/utils/request-context';
import { PrismaService } from '../../database/prisma.service';
import { Prisma, UserStatus, type User } from '../../database/prisma/generated/client';
import { PasswordHasher } from '../../modules/authentication/password/password-hasher.service';
import { AccountReopenService } from '../../modules/users/account-reopen.service';
import {
  accountLocked,
  accountUnavailable,
  emailAlreadyRegistered,
  invalidCredentials,
} from './candidate-auth.errors';
import { CandidateEmailVerificationService } from './candidate-email-verification.service';
import { CandidateLoginLockout } from './candidate-login-lockout.service';
import { CandidateSessionService, type IssuedCandidateSession } from './candidate-session.service';
import type { CandidateLogInDto, CandidateSignUpDto } from './dto/candidate-auth.dto';

const UNIQUE_VIOLATION = 'P2002';

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Candidate accounts: sign up and log in with a password. Deleting an account is a
 * request an administrator answers (gateway/account-deactivation).
 */
@Injectable()
export class CandidateAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly sessions: CandidateSessionService,
    private readonly verification: CandidateEmailVerificationService,
    private readonly lockout: CandidateLoginLockout,
    private readonly reopen: AccountReopenService,
  ) {}

  /**
   * Creates an unverified account, emails the verification code and starts a session.
   * As designed, an address that already has an account gets EMAIL_ALREADY_REGISTERED.
   */
  async signUp(
    input: CandidateSignUpDto,
    context: RequestContext,
  ): Promise<IssuedCandidateSession> {
    const email = normaliseEmail(input.email);
    const passwordHash = await this.hasher.hash(input.password);
    const now = new Date();
    let created: { user: User; code: string };
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email,
            firstName: input.firstName,
            lastName: input.lastName,
            passwordHash,
            termsAcceptedAt: now,
            passwordChangedAt: now,
          },
        });
        return { user, code: await this.verification.createFirstCode(tx, user.id, now) };
      });
    } catch (error: unknown) {
      if (isUniqueViolation(error)) throw emailAlreadyRegistered();
      throw error;
    }
    this.verification.send(created.user, created.code);
    return this.sessions.start(created.user, context, { persistent: true });
  }

  /**
   * Checks the password. Unknown emails and wrong passwords get the same answer, and
   * the 5-try pause applies to any address, so neither reveals who has an account.
   */
  async logIn(input: CandidateLogInDto, context: RequestContext): Promise<IssuedCandidateSession> {
    const email = normaliseEmail(input.email);
    const reservation = await this.lockout.reserveAttempt(email);
    if (!reservation.allowed) throw accountLocked(reservation.lockedUntil);

    const user = await this.prisma.user.findUnique({ where: { email } });
    const matches = user?.passwordHash
      ? await this.hasher.verify(user.passwordHash, input.password)
      : await this.hasher.verifyAgainstDummy(input.password);
    if (!user || !matches) {
      const outcome = await this.lockout.registerFailure(email, reservation.attempt);
      throw outcome.locked
        ? accountLocked(outcome.lockedUntil)
        : invalidCredentials(outcome.attemptsRemaining);
    }

    await this.lockout.clearFailures(email);
    // Logging in within 30 days of an approved deactivation keeps the account.
    const { user: current, reopened } = await this.reopen.reopenIfClosed(user);
    // Only someone who knows the password learns that the account can't be used.
    if (current.status !== UserStatus.ACTIVE) throw accountUnavailable(current.status);
    if (current.passwordHash && this.hasher.needsRehash(current.passwordHash)) {
      await this.prisma.user.update({
        where: { id: current.id },
        data: { passwordHash: await this.hasher.hash(input.password) },
      });
    }
    return this.sessions.start(current, context, {
      persistent: input.remember,
      accountRestored: reopened,
    });
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}

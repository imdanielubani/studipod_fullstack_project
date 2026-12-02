import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../common/utils/request-context';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { Prisma, UserStatus, type User } from '../../database/prisma/generated/client';
import { PasswordHasher } from '../../modules/authentication/password/password-hasher.service';
import {
  accountLocked,
  accountSuspended,
  candidateUnauthenticated,
  emailAlreadyRegistered,
  invalidCredentials,
  passwordIncorrect,
} from './candidate-auth.errors';
import { CandidateEmailVerificationService } from './candidate-email-verification.service';
import { CandidateLoginLockout } from './candidate-login-lockout.service';
import { CandidateSessionService, type IssuedCandidateSession } from './candidate-session.service';
import type { CandidateLogInDto, CandidateSignUpDto } from './dto/candidate-auth.dto';

const UNIQUE_VIOLATION = 'P2002';

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Candidate accounts: sign up, log in with a password, and delete the account. */
@Injectable()
export class CandidateAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly sessions: CandidateSessionService,
    private readonly verification: CandidateEmailVerificationService,
    private readonly lockout: CandidateLoginLockout,
    private readonly storage: ObjectStorage,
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
    // Only someone who knows the password learns that the account is suspended.
    if (user.status !== UserStatus.ACTIVE) throw accountSuspended();
    if (user.passwordHash && this.hasher.needsRehash(user.passwordHash)) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await this.hasher.hash(input.password) },
      });
    }
    return this.sessions.start(user, context, { persistent: input.remember });
  }

  /**
   * Permanently deletes the account and everything that cascades from it, after
   * checking the password. Wrong passwords count toward the same 5-try pause as log in.
   */
  async deleteAccount(userId: string, password: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw candidateUnauthenticated();
    const email = normaliseEmail(user.email);
    const reservation = await this.lockout.reserveAttempt(email);
    if (!reservation.allowed) throw accountLocked(reservation.lockedUntil);

    const matches = user.passwordHash
      ? await this.hasher.verify(user.passwordHash, password)
      : await this.hasher.verifyAgainstDummy(password);
    if (!matches) {
      const outcome = await this.lockout.registerFailure(email, reservation.attempt);
      if (outcome.locked) throw accountLocked(outcome.lockedUntil);
      throw passwordIncorrect();
    }
    await this.lockout.clearFailures(email);
    await this.prisma.user.delete({ where: { id: user.id } });
    // The public photo goes too; a failed delete is logged by the storage client.
    if (user.photoKey) await this.storage.deletePublicObjectSafely(user.photoKey);
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}

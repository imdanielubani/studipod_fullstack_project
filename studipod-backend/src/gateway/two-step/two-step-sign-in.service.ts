import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { Redis } from 'ioredis';
import type { RequestContext } from '../../common/utils/request-context';
import { generateOpaqueToken, hmacDigest } from '../../common/utils/secure-token';
import { jwtConfig } from '../../config/jwt.config';
import { PrismaService } from '../../database/prisma.service';
import { UserStatus, type User } from '../../database/prisma/generated/client';
import { TwoStepStore } from '../../modules/authentication/two-step/two-step.store';
import { AccountReopenService } from '../../modules/users/account-reopen.service';
import { REDIS_CLIENT } from '../../shared/redis/redis.module';
import { accountUnavailable } from '../candidate-auth/candidate-auth.errors';
import {
  CandidateSessionService,
  type IssuedCandidateSession,
} from '../candidate-auth/candidate-session.service';
import { TWO_STEP_SIGN_IN_RULES as RULES } from './two-step.constants';
import { twoStepChallengeInvalid } from './two-step.errors';
import { TwoStepService, type SecondFactor } from './two-step.service';

/** The answer to a correct password (or Google / Apple) when two-step is on. */
export interface TwoStepChallengeView {
  readonly twoStepRequired: true;
  readonly challengeToken: string;
  readonly expiresAt: string;
}

export type SignInOutcome =
  | { readonly kind: 'session'; readonly issued: IssuedCandidateSession }
  | { readonly kind: 'two-step'; readonly challenge: TwoStepChallengeView };

const PERSISTENT = '1';

/**
 * The last part of every log-in (password, Google or Apple). Without two-step it starts the
 * session. With two-step it starts nothing: it returns a single-use challenge, kept in Valkey
 * for 5 minutes and bound to the account, and the session starts only when a code from the
 * authenticator app (or a recovery code) is sent with it. Reopening an account closed on
 * request happens only then too.
 */
@Injectable()
export class TwoStepSignInService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: TwoStepStore,
    private readonly twoStep: TwoStepService,
    private readonly sessions: CandidateSessionService,
    private readonly reopen: AccountReopenService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(jwtConfig.KEY) private readonly config: ConfigType<typeof jwtConfig>,
  ) {}

  async finish(
    user: User,
    context: RequestContext,
    { persistent }: { readonly persistent: boolean },
  ): Promise<SignInOutcome> {
    if (!(await this.store.isEnabled(user.id))) {
      return { kind: 'session', issued: await this.complete(user, context, persistent) };
    }
    // Only someone who knows the password learns that the account can't be used.
    if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.BLOCKED) {
      throw accountUnavailable(user.status);
    }
    const token = generateOpaqueToken();
    const key = this.key(token);
    await this.redis
      .multi()
      .hset(key, { userId: user.id, persistent: persistent ? PERSISTENT : '0', attempts: '0' })
      .pexpire(key, RULES.challengeTtlMs)
      .exec();
    return {
      kind: 'two-step',
      challenge: {
        twoStepRequired: true,
        challengeToken: token,
        expiresAt: new Date(Date.now() + RULES.challengeTtlMs).toISOString(),
      },
    };
  }

  /** The code step: a code or a recovery code with the challenge starts the session. */
  async verify(
    challengeToken: string,
    factor: SecondFactor,
    context: RequestContext,
  ): Promise<IssuedCandidateSession> {
    const key = this.key(challengeToken);
    const stored = await this.redis.hgetall(key);
    const userId = stored.userId;
    if (!userId) throw twoStepChallengeInvalid();
    // Counted before the check, so parallel guesses can't exceed the limit.
    const attempts = await this.redis.hincrby(key, 'attempts', 1);
    if (attempts > RULES.maxChallengeAttempts) {
      await this.redis.del(key);
      throw twoStepChallengeInvalid();
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      await this.redis.del(key);
      throw twoStepChallengeInvalid();
    }

    let used;
    try {
      used = await this.twoStep.verify(user.id, factor);
    } catch (error: unknown) {
      if (attempts >= RULES.maxChallengeAttempts) await this.redis.del(key);
      throw error;
    }
    // Single use: only the request that deletes it goes on.
    if ((await this.redis.del(key)) !== 1) throw twoStepChallengeInvalid();
    if (used.kind === 'recovery-code') await this.twoStep.recoveryCodeUsed(user, used.codesLeft);
    return this.complete(user, context, stored.persistent === PERSISTENT);
  }

  private async complete(
    user: User,
    context: RequestContext,
    persistent: boolean,
  ): Promise<IssuedCandidateSession> {
    // Logging in within 30 days of an approved deactivation keeps the account.
    const { user: current, reopened } = await this.reopen.reopenIfClosed(user);
    // Only someone who knows the password learns that the account can't be used.
    if (current.status !== UserStatus.ACTIVE) throw accountUnavailable(current.status);
    return this.sessions.start(current, context, { persistent, accountRestored: reopened });
  }

  private key(token: string): string {
    return `candidate-auth:two-step-challenge:${hmacDigest(
      this.config.candidate.refreshSecret,
      `two-step-challenge:${token}`,
    )}`;
  }
}

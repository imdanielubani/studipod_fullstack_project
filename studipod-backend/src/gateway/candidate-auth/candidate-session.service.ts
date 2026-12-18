import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Redis } from 'ioredis';
import type { RequestContext } from '../../common/utils/request-context';
import { generateOpaqueToken, hmacDigest } from '../../common/utils/secure-token';
import { jwtConfig } from '../../config/jwt.config';
import { PrismaService } from '../../database/prisma.service';
import { UserStatus, type User, type UserSession } from '../../database/prisma/generated/client';
import { forgetPushOfEndedSessions } from '../../modules/push-notifications/session-push-subscriptions';
import { PLAN_TO_API, type PlanValue } from '../../modules/users/account-plan';
import { REDIS_CLIENT } from '../../shared/redis/redis.module';
import {
  CANDIDATE_AUTH_RULES,
  CANDIDATE_SESSION_REVOKED_REASONS,
} from './candidate-auth.constants';
import { candidateUnauthenticated } from './candidate-auth.errors';

/** The `Candidate` object of the webapp contract. */
export interface CandidateView {
  readonly id: string;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly emailVerified: boolean;
  readonly onboardingCompleted: boolean;
  readonly homeIntroSeen: boolean;
  /** Free or Plus (set by administrators until billing exists). */
  readonly plan: PlanValue;
}

export function candidateView(user: User): CandidateView {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    emailVerified: user.emailVerifiedAt !== null,
    onboardingCompleted: user.onboardingCompletedAt !== null,
    homeIntroSeen: user.homeIntroSeenAt !== null,
    plan: PLAN_TO_API[user.plan],
  };
}

/** The `Session` object the webapp keeps in memory. */
export interface CandidateSessionView {
  readonly accessToken: string;
  readonly accessTokenExpiresAt: string;
  readonly candidate: CandidateView;
  /** True when this log-in reopened an account closed after a deactivation request. */
  readonly accountRestored?: true;
}

/** The candidate behind a verified access token. */
export interface AuthenticatedCandidate {
  readonly id: string;
  readonly email: string;
  readonly sessionId: string;
}

interface AccessTokenClaims {
  readonly sub: string;
  readonly sid: string;
}

export interface IssuedCandidateSession {
  readonly view: CandidateSessionView;
  /** Raw refresh token for the HttpOnly cookie. Never stored or logged. */
  readonly refreshToken: string;
  /** False: "Keep me logged in" was off, so the cookie ends with the browser. */
  readonly persistent: boolean;
}

const MS_PER_SECOND = 1000;

/**
 * Candidate sessions: one per signed-in browser or installed app, each with a
 * family of single-use refresh tokens. Mirrors the administrator sessions, with
 * a separate table, secret, audience and cookie.
 */
@Injectable()
export class CandidateSessionService {
  private readonly logger = new Logger(CandidateSessionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(jwtConfig.KEY) private readonly config: ConfigType<typeof jwtConfig>,
  ) {}

  /** Starts a session for a candidate who has just logged in or signed up. */
  async start(
    user: User,
    context: RequestContext,
    {
      persistent,
      accountRestored = false,
    }: { readonly persistent: boolean; readonly accountRestored?: boolean },
  ): Promise<IssuedCandidateSession> {
    const now = new Date();
    const session = await this.prisma.userSession.create({
      data: {
        userId: user.id,
        persistent,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        location: context.location,
        lastUsedAt: now,
      },
    });
    const refreshToken = generateOpaqueToken();
    await this.prisma.userRefreshToken.create({
      data: {
        sessionId: session.id,
        tokenDigest: this.digest(refreshToken),
        expiresAt: this.idleDeadline(now),
      },
    });
    const view = await this.view(user, session);
    return {
      view: accountRestored ? { ...view, accountRestored: true } : view,
      refreshToken,
      persistent,
    };
  }

  /**
   * Exchanges a refresh token for a new access token and rotates it. Used by the
   * webapp on every start or reload to restore the session. A token already rotated,
   * outside a short grace window, was copied: the whole session is revoked.
   */
  async refresh(rawToken: string | undefined): Promise<IssuedCandidateSession> {
    if (!rawToken) throw candidateUnauthenticated();
    const token = await this.prisma.userRefreshToken.findUnique({
      where: { tokenDigest: this.digest(rawToken) },
      include: { session: { include: { user: true } } },
    });
    if (!token || token.session.revokedAt) throw candidateUnauthenticated();

    const { session } = token;
    const { user } = session;
    const now = new Date();
    if (token.replacedAt && !this.withinGrace(token.replacedAt, now)) {
      throw await this.tokenReused(session);
    }
    if (this.isIdle(session, now) || token.expiresAt <= now) {
      await this.revokeSession(session.id, CANDIDATE_SESSION_REVOKED_REASONS.idle);
      throw candidateUnauthenticated();
    }
    if (user.status !== UserStatus.ACTIVE) {
      await this.revokeSession(session.id, CANDIDATE_SESSION_REVOKED_REASONS.accountSuspended);
      throw candidateUnauthenticated();
    }

    // The first presenter rotates the token. A second presenter shortly after
    // (two tabs starting together) gets one successor, once; any further use is theft.
    const { count } = await this.prisma.userRefreshToken.updateMany({
      where: { id: token.id, replacedAt: null },
      data: { replacedAt: now },
    });
    if (count === 0 && !(await this.claimGrace(token.id, token.replacedAt ?? now, now))) {
      throw await this.tokenReused(session);
    }

    const refreshToken = await this.prisma.$transaction(async (tx) => {
      const raw = generateOpaqueToken();
      await tx.userRefreshToken.create({
        data: {
          sessionId: session.id,
          tokenDigest: this.digest(raw),
          expiresAt: this.idleDeadline(now),
        },
      });
      await tx.userSession.update({ where: { id: session.id }, data: { lastUsedAt: now } });
      await tx.user.update({ where: { id: user.id }, data: { lastActiveAt: now } });
      return raw;
    });
    return {
      view: await this.view(user, session),
      refreshToken,
      persistent: session.persistent,
    };
  }

  /**
   * Verifies an access token and that its session and account are still valid, on every
   * request, so logging out or suspending an account takes effect immediately.
   */
  async authenticate(accessToken: string): Promise<AuthenticatedCandidate | null> {
    const claims = await this.verifyAccessToken(accessToken);
    if (!claims) return null;
    const session = await this.prisma.userSession.findUnique({
      where: { id: claims.sid },
      include: { user: true },
    });
    if (
      !session ||
      session.revokedAt ||
      session.userId !== claims.sub ||
      session.user.status !== UserStatus.ACTIVE ||
      this.isIdle(session, new Date())
    ) {
      return null;
    }
    return { id: session.user.id, email: session.user.email, sessionId: session.id };
  }

  /**
   * Ends the session named by the refresh cookie and/or the access token; with
   * `allDevices`, every session of that account. Succeeds when already logged out.
   */
  async logOut(
    rawToken: string | undefined,
    accessToken: string | null,
    { allDevices }: { readonly allDevices: boolean },
  ): Promise<void> {
    const sessionIds = new Set<string>();
    if (rawToken) {
      const token = await this.prisma.userRefreshToken.findUnique({
        where: { tokenDigest: this.digest(rawToken) },
        select: { sessionId: true },
      });
      if (token) sessionIds.add(token.sessionId);
    }
    if (accessToken) {
      // Only a token of a live session counts, so an old token cannot end other sessions.
      const candidate = await this.authenticate(accessToken);
      if (candidate) sessionIds.add(candidate.sessionId);
    }
    if (sessionIds.size === 0) return;

    if (!allDevices) {
      await this.prisma.userSession.updateMany({
        where: { id: { in: [...sessionIds] }, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: CANDIDATE_SESSION_REVOKED_REASONS.loggedOut },
      });
      // This browser no longer gets push for the account it logged out of.
      await this.prisma.pushSubscription.deleteMany({
        where: { sessionId: { in: [...sessionIds] } },
      });
      return;
    }
    const sessions = await this.prisma.userSession.findMany({
      where: { id: { in: [...sessionIds] } },
      select: { userId: true },
    });
    for (const userId of new Set(sessions.map((session) => session.userId))) {
      await this.revokeAllSessions(userId, CANDIDATE_SESSION_REVOKED_REASONS.loggedOutEverywhere);
    }
  }

  /** Ends every active session of a candidate (and push on their browsers). Returns how many. */
  async revokeAllSessions(userId: string, reason: string): Promise<number> {
    const { count } = await this.prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    await forgetPushOfEndedSessions(this.prisma, userId, { includeUnlinked: true });
    return count;
  }

  private async view(user: User, session: UserSession): Promise<CandidateSessionView> {
    const accessTtlSeconds = Math.floor(this.config.candidate.accessTtlMs / MS_PER_SECOND);
    const issuedAt = Date.now();
    const accessToken = await this.jwt.signAsync(
      { sid: session.id },
      {
        secret: this.config.candidate.accessSecret,
        algorithm: 'HS512',
        audience: this.config.candidate.audience,
        issuer: this.config.issuer,
        subject: user.id,
        jwtid: randomUUID(),
        expiresIn: accessTtlSeconds,
      },
    );
    return {
      accessToken,
      accessTokenExpiresAt: new Date(issuedAt + accessTtlSeconds * MS_PER_SECOND).toISOString(),
      candidate: candidateView(user),
    };
  }

  private async verifyAccessToken(token: string): Promise<AccessTokenClaims | null> {
    try {
      const claims = await this.jwt.verifyAsync<Record<string, unknown>>(token, {
        secret: this.config.candidate.accessSecret,
        algorithms: ['HS512'],
        audience: this.config.candidate.audience,
        issuer: this.config.issuer,
      });
      const { sub, sid } = claims;
      return typeof sub === 'string' && typeof sid === 'string' ? { sub, sid } : null;
    } catch {
      return null;
    }
  }

  /** True for the single caller allowed to reuse a just-rotated token. */
  private async claimGrace(tokenId: string, replacedAt: Date, now: Date): Promise<boolean> {
    if (!this.withinGrace(replacedAt, now)) return false;
    const claimed = await this.redis.set(
      `candidate-auth:refresh-grace:${tokenId}`,
      '1',
      'PX',
      CANDIDATE_AUTH_RULES.refreshReuseGraceMs,
      'NX',
    );
    return claimed === 'OK';
  }

  /** A rotated refresh token came back: revoke the whole session (likely theft). */
  private async tokenReused(session: UserSession): Promise<Error> {
    await this.revokeSession(session.id, CANDIDATE_SESSION_REVOKED_REASONS.tokenReuse);
    this.logger.warn(
      `Candidate refresh token reused; session ${session.id} of user ${session.userId} revoked`,
    );
    return candidateUnauthenticated();
  }

  private async revokeSession(sessionId: string, reason: string): Promise<void> {
    await this.prisma.userSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    await this.prisma.pushSubscription.deleteMany({ where: { sessionId } });
  }

  private withinGrace(replacedAt: Date, now: Date): boolean {
    return now.getTime() - replacedAt.getTime() <= CANDIDATE_AUTH_RULES.refreshReuseGraceMs;
  }

  private isIdle(session: UserSession, now: Date): boolean {
    return (
      session.lastUsedAt.getTime() + this.config.candidate.sessionIdleTimeoutMs <= now.getTime()
    );
  }

  private idleDeadline(now: Date): Date {
    return new Date(now.getTime() + this.config.candidate.sessionIdleTimeoutMs);
  }

  private digest(rawToken: string): string {
    return hmacDigest(this.config.candidate.refreshSecret, `refresh:${rawToken}`);
  }
}

import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { RequestContext } from '../../../common/utils/request-context';
import { generateOpaqueToken, hmacDigest } from '../../../common/utils/secure-token';
import { jwtConfig } from '../../../config/jwt.config';
import { PrismaService } from '../../../database/prisma.service';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import type { AdminSession } from '../../../database/prisma/generated/client';
import {
  AdministratorsService,
  canUseConsole,
  type AdministratorWithAccess,
} from '../../admin/administrators/administrators.service';
import { AuditLogService, AuditOutcome } from '../../admin/audit-logs/audit-log.service';
import {
  ADMIN_AUTH_AUDIT,
  ADMIN_AUTH_RULES,
  SESSION_REVOKED_REASONS,
} from './admin-auth.constants';
import { unauthenticated } from './admin-auth.errors';
import { SignInLockoutService } from './sign-in-lockout.service';

interface SignInEvent {
  readonly at: string;
  readonly location: string | null;
}

/** The `Session` object of the admin authentication contract. */
export interface AdminSessionView {
  readonly accessToken: string;
  readonly accessTokenExpiresAt: string;
  readonly administrator: {
    readonly id: string;
    readonly email: string;
    readonly firstName: string;
    readonly lastName: string;
    /** Public URL of the profile photo, or null to show initials. */
    readonly photoUrl: string | null;
    readonly roles: readonly string[];
    readonly permissions: readonly string[];
  };
  readonly currentSignIn: SignInEvent | null;
  readonly lastSignIn: SignInEvent | null;
}

export interface IssuedSession {
  readonly view: AdminSessionView;
  /** Raw refresh token for the HttpOnly cookie. Never stored or logged. */
  readonly refreshToken: string;
}

/** The administrator behind a verified access token. */
export interface AuthenticatedAdministrator {
  readonly id: string;
  readonly email: string;
  readonly sessionId: string;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}

interface AccessTokenClaims {
  readonly sub: string;
  readonly sid: string;
}

const MS_PER_SECOND = 1000;

@Injectable()
export class AdminSessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly administrators: AdministratorsService,
    private readonly audit: AuditLogService,
    private readonly lockout: SignInLockoutService,
    private readonly storage: ObjectStorage,
    @Inject(jwtConfig.KEY) private readonly config: ConfigType<typeof jwtConfig>,
  ) {}

  /** Starts a session after a successful sign-in. */
  async start(
    administrator: AdministratorWithAccess,
    context: RequestContext,
  ): Promise<IssuedSession> {
    const now = new Date();
    const session = await this.prisma.adminSession.create({
      data: {
        administratorId: administrator.account.id,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        location: context.location,
        lastUsedAt: now,
      },
    });
    const refreshToken = await this.createRefreshToken(session.id, now);
    return { view: await this.view(administrator, session), refreshToken };
  }

  /**
   * Exchanges a refresh token for a new session view and rotates it. A token
   * that was already rotated (outside a short grace window) means it was
   * copied: the whole session is revoked.
   */
  async refresh(rawToken: string | undefined, context: RequestContext): Promise<IssuedSession> {
    if (!rawToken) throw unauthenticated();
    const token = await this.prisma.adminRefreshToken.findUnique({
      where: { tokenDigest: this.digest(rawToken) },
      include: { session: true },
    });
    if (!token || token.session.revokedAt) throw unauthenticated();

    const { session } = token;
    const now = new Date();
    if (token.replacedAt && !this.withinGrace(token.replacedAt, now)) {
      throw await this.tokenReused(session.id, session.administratorId, context);
    }
    if (this.isIdle(session, now) || token.expiresAt <= now) {
      await this.revokeSession(session.id, SESSION_REVOKED_REASONS.idle);
      throw unauthenticated();
    }

    const administrator = await this.administrators.findById(session.administratorId);
    if (!administrator || !canUseConsole(administrator)) {
      await this.revokeSession(session.id, SESSION_REVOKED_REASONS.accessRemoved);
      throw unauthenticated();
    }

    // The first presenter rotates the token. A second presenter shortly after
    // (two tabs refreshing together) gets one successor, once; any further use is theft.
    const { count } = await this.prisma.adminRefreshToken.updateMany({
      where: { id: token.id, replacedAt: null },
      data: { replacedAt: now },
    });
    if (count === 0) {
      const claimed =
        this.withinGrace(token.replacedAt ?? now, now) &&
        (await this.lockout.claimOnce(
          `refresh-grace:${token.id}`,
          ADMIN_AUTH_RULES.refreshReuseGraceMs,
        ));
      if (!claimed) throw await this.tokenReused(session.id, session.administratorId, context);
    }

    const refreshToken = await this.prisma.$transaction(async (tx) => {
      const raw = generateOpaqueToken();
      await tx.adminRefreshToken.create({
        data: {
          sessionId: session.id,
          tokenDigest: this.digest(raw),
          expiresAt: this.idleDeadline(now),
        },
      });
      await tx.adminSession.update({ where: { id: session.id }, data: { lastUsedAt: now } });
      await tx.administrator.update({
        where: { id: session.administratorId },
        data: { lastActiveAt: now },
      });
      return raw;
    });
    return { view: await this.view(administrator, session), refreshToken };
  }

  /** Ends the session named by the refresh cookie and/or the access token. */
  async signOut(
    rawToken: string | undefined,
    accessToken: string | null,
    context: RequestContext,
  ): Promise<void> {
    const sessionIds = new Set<string>();
    if (rawToken) {
      const token = await this.prisma.adminRefreshToken.findUnique({
        where: { tokenDigest: this.digest(rawToken) },
        select: { sessionId: true },
      });
      if (token) sessionIds.add(token.sessionId);
    }
    if (accessToken) {
      const claims = await this.verifyAccessToken(accessToken);
      if (claims) sessionIds.add(claims.sid);
    }

    for (const sessionId of sessionIds) {
      const session = await this.revokeSession(sessionId, SESSION_REVOKED_REASONS.signedOut);
      if (session) {
        await this.audit.recordSafely({
          action: ADMIN_AUTH_AUDIT.signedOut,
          outcome: AuditOutcome.SUCCESS,
          administratorId: session.administratorId,
          context,
          metadata: { sessionId },
        });
      }
    }
  }

  /**
   * Signs an administrator out everywhere (password change, access removed),
   * optionally keeping one session. Returns how many sessions were ended.
   */
  async revokeAllSessions(
    administratorId: string,
    reason: string,
    exceptSessionId?: string,
  ): Promise<number> {
    const { count } = await this.prisma.adminSession.updateMany({
      where: {
        administratorId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    return count;
  }

  /** Verifies an access token and that its session and account are still valid. */
  async authenticate(accessToken: string): Promise<AuthenticatedAdministrator | null> {
    const claims = await this.verifyAccessToken(accessToken);
    if (!claims) return null;
    const session = await this.prisma.adminSession.findUnique({ where: { id: claims.sid } });
    if (
      !session ||
      session.revokedAt ||
      session.administratorId !== claims.sub ||
      this.isIdle(session, new Date())
    ) {
      return null;
    }
    const administrator = await this.administrators.findById(claims.sub);
    if (!administrator || !canUseConsole(administrator)) return null;
    return {
      id: administrator.account.id,
      email: administrator.account.email,
      sessionId: session.id,
      roles: administrator.roles,
      permissions: administrator.permissions,
    };
  }

  private async view(
    administrator: AdministratorWithAccess,
    session: AdminSession,
  ): Promise<AdminSessionView> {
    const { account } = administrator;
    const accessTtlSeconds = Math.floor(this.config.admin.accessTtlMs / MS_PER_SECOND);
    const issuedAt = Date.now();
    const accessToken = await this.jwt.signAsync(
      { sid: session.id, roles: administrator.roles },
      {
        secret: this.config.admin.accessSecret,
        algorithm: 'HS512',
        audience: this.config.admin.audience,
        issuer: this.config.issuer,
        subject: account.id,
        jwtid: randomUUID(),
        expiresIn: accessTtlSeconds,
      },
    );
    const previous = await this.prisma.adminSession.findFirst({
      where: { administratorId: account.id, createdAt: { lt: session.createdAt } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true, location: true },
    });
    return {
      accessToken,
      accessTokenExpiresAt: new Date(issuedAt + accessTtlSeconds * MS_PER_SECOND).toISOString(),
      administrator: {
        id: account.id,
        email: account.email,
        firstName: account.firstName,
        lastName: account.lastName,
        photoUrl: this.storage.publicUrlOrNull(account.photoKey),
        roles: administrator.roles,
        permissions: administrator.permissions,
      },
      currentSignIn: { at: session.createdAt.toISOString(), location: session.location },
      lastSignIn: previous
        ? { at: previous.createdAt.toISOString(), location: previous.location }
        : null,
    };
  }

  private async verifyAccessToken(token: string): Promise<AccessTokenClaims | null> {
    try {
      const claims = await this.jwt.verifyAsync<Record<string, unknown>>(token, {
        secret: this.config.admin.accessSecret,
        algorithms: ['HS512'],
        audience: this.config.admin.audience,
        issuer: this.config.issuer,
      });
      const { sub, sid } = claims;
      return typeof sub === 'string' && typeof sid === 'string' ? { sub, sid } : null;
    } catch {
      return null;
    }
  }

  private async createRefreshToken(sessionId: string, now: Date): Promise<string> {
    const raw = generateOpaqueToken();
    await this.prisma.adminRefreshToken.create({
      data: { sessionId, tokenDigest: this.digest(raw), expiresAt: this.idleDeadline(now) },
    });
    return raw;
  }

  private async revokeSession(sessionId: string, reason: string): Promise<AdminSession | null> {
    const { count } = await this.prisma.adminSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    return count > 0 ? this.prisma.adminSession.findUnique({ where: { id: sessionId } }) : null;
  }

  private withinGrace(replacedAt: Date, now: Date): boolean {
    return now.getTime() - replacedAt.getTime() <= ADMIN_AUTH_RULES.refreshReuseGraceMs;
  }

  /** A rotated refresh token came back: revoke the whole session (likely theft). */
  private async tokenReused(
    sessionId: string,
    administratorId: string,
    context: RequestContext,
  ): Promise<Error> {
    await this.revokeSession(sessionId, SESSION_REVOKED_REASONS.tokenReuse);
    await this.audit.recordSafely({
      action: ADMIN_AUTH_AUDIT.refreshReuse,
      outcome: AuditOutcome.FAILURE,
      administratorId,
      context,
      metadata: { sessionId },
    });
    return unauthenticated();
  }

  private isIdle(session: AdminSession, now: Date): boolean {
    return session.lastUsedAt.getTime() + this.config.admin.sessionIdleTimeoutMs <= now.getTime();
  }

  private idleDeadline(now: Date): Date {
    return new Date(now.getTime() + this.config.admin.sessionIdleTimeoutMs);
  }

  private digest(rawToken: string): string {
    return hmacDigest(this.config.admin.refreshSecret, `refresh:${rawToken}`);
  }
}

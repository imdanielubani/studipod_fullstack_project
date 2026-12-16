import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { describeDevice, type DeviceKind } from '../../common/utils/client-device';
import { jwtConfig } from '../../config/jwt.config';
import { PrismaService } from '../../database/prisma.service';
import { AuditOutcome, type UserSession } from '../../database/prisma/generated/client';
import { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import { isUuid } from '../../modules/authentication/admin/account/uuid';
import { forgetPushOfEndedSessions } from '../../modules/push-notifications/session-push-subscriptions';
import {
  ACCOUNT_AUDIT,
  ACCOUNT_RULES as RULES,
  ACCOUNT_SESSION_REVOKED_REASONS,
} from './account.constants';
import { currentSession, sessionNotFound } from './account.errors';

/** One signed-in browser or app in Settings › Password & security. Never the IP address. */
export interface DeviceSessionView {
  readonly id: string;
  /** "Chrome on macOS", read from the browser's User-Agent on the server. */
  readonly device: string;
  readonly kind: DeviceKind;
  /** "London, GB" from the network's approximate location, or null. */
  readonly location: string | null;
  readonly signedInAt: string;
  /** Approximate: updated when the app renews its session (every few minutes while open). */
  readonly lastActiveAt: string;
  readonly isActiveNow: boolean;
  readonly isCurrent: boolean;
}

type SessionRow = Pick<UserSession, 'id' | 'userAgent' | 'location' | 'createdAt' | 'lastUsedAt'>;

export function deviceSessionView(
  session: SessionRow,
  currentSessionId: string,
  now: Date,
): DeviceSessionView {
  const device = describeDevice(session.userAgent);
  const isCurrent = session.id === currentSessionId;
  return {
    id: session.id,
    device: device.label,
    kind: device.kind,
    location: session.location,
    signedInAt: session.createdAt.toISOString(),
    lastActiveAt: (isCurrent ? now : session.lastUsedAt).toISOString(),
    isActiveNow:
      isCurrent || now.getTime() - session.lastUsedAt.getTime() <= RULES.activeNowWindowMs,
    isCurrent,
  };
}

/** This device first, then the most recently used. */
export function orderDevices(views: readonly DeviceSessionView[]): DeviceSessionView[] {
  return [...views].sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    return b.lastActiveAt.localeCompare(a.lastActiveAt);
  });
}

/**
 * Where you're logged in: the candidate's live sessions (not logged out, not idle for 30
 * days), logging one out, and logging out every other device.
 */
@Injectable()
export class AccountSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    @Inject(jwtConfig.KEY) private readonly config: ConfigType<typeof jwtConfig>,
  ) {}

  async list(
    userId: string,
    currentSessionId: string,
    now: Date = new Date(),
  ): Promise<DeviceSessionView[]> {
    const sessions = await this.prisma.userSession.findMany({
      where: {
        userId,
        revokedAt: null,
        lastUsedAt: { gt: new Date(now.getTime() - this.config.candidate.sessionIdleTimeoutMs) },
      },
      select: { id: true, userAgent: true, location: true, createdAt: true, lastUsedAt: true },
      orderBy: { lastUsedAt: 'desc' },
    });
    return orderDevices(sessions.map((s) => deviceSessionView(s, currentSessionId, now)));
  }

  async end(userId: string, currentSessionId: string, sessionId: string): Promise<void> {
    if (sessionId === currentSessionId) throw currentSession();
    if (!isUuid(sessionId)) throw sessionNotFound();
    const { count } = await this.prisma.userSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: {
        revokedAt: new Date(),
        revokedReason: ACCOUNT_SESSION_REVOKED_REASONS.signedOutFromSettings,
      },
    });
    if (count === 0) throw sessionNotFound();
    await this.prisma.pushSubscription.deleteMany({ where: { sessionId, userId } });
    await this.audit.recordSafely({
      action: ACCOUNT_AUDIT.sessionEnded,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId, sessionId },
    });
  }

  /** "Log out everywhere else": every session but this one. Returns how many ended. */
  async endOthers(userId: string, currentSessionId: string): Promise<{ ended: number }> {
    const { count } = await this.prisma.userSession.updateMany({
      where: { userId, revokedAt: null, id: { not: currentSessionId } },
      data: {
        revokedAt: new Date(),
        revokedReason: ACCOUNT_SESSION_REVOKED_REASONS.signedOutOthers,
      },
    });
    await forgetPushOfEndedSessions(this.prisma, userId, { includeUnlinked: true });
    await this.audit.recordSafely({
      action: ACCOUNT_AUDIT.otherSessionsEnded,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId, ended: count },
    });
    return { ended: count };
  }
}

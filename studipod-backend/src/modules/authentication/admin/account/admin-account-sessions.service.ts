import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import {
  describeDevice,
  maskIpAddress,
  type ClientDevice,
} from '../../../../common/utils/client-device';
import type { RequestContext } from '../../../../common/utils/request-context';
import { jwtConfig } from '../../../../config/jwt.config';
import { PrismaService } from '../../../../database/prisma.service';
import { AuditLogService, AuditOutcome } from '../../../admin/audit-logs/audit-log.service';
import { SESSION_REVOKED_REASONS } from '../admin-auth.constants';
import type { AuthenticatedAdministrator } from '../admin-session.service';
import { ADMIN_ACCOUNT_AUDIT } from './admin-account.constants';
import { cannotSignOutCurrentSession, sessionNotFound } from './admin-account.errors';
import { isUuid } from './uuid';

/** The `Session` object of the admin account contract. */
export interface AccountSessionView {
  readonly id: string;
  readonly device: ClientDevice;
  readonly location: string | null;
  readonly ipMasked: string | null;
  readonly lastActiveAt: string;
  readonly isCurrent: boolean;
}

/** Active sessions of the signed-in administrator, and signing them out. */
@Injectable()
export class AdminAccountSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    @Inject(jwtConfig.KEY) private readonly jwt: ConfigType<typeof jwtConfig>,
  ) {}

  /** Sessions still usable (not signed out, not idle), this device first, then most recent. */
  async list(current: AuthenticatedAdministrator): Promise<AccountSessionView[]> {
    const now = new Date();
    const sessions = await this.prisma.adminSession.findMany({
      where: {
        administratorId: current.id,
        revokedAt: null,
        lastUsedAt: { gt: new Date(now.getTime() - this.jwt.admin.sessionIdleTimeoutMs) },
      },
      orderBy: { lastUsedAt: 'desc' },
    });
    return sessions
      .map((session) => {
        const isCurrent = session.id === current.sessionId;
        return {
          id: session.id,
          device: describeDevice(session.userAgent),
          location: session.location,
          ipMasked: maskIpAddress(session.ipAddress),
          // The current session is in use right now; others update on each token refresh.
          lastActiveAt: (isCurrent ? now : session.lastUsedAt).toISOString(),
          isCurrent,
        };
      })
      .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));
  }

  /** Signs out one of the administrator's other sessions. Repeating it is harmless. */
  async signOut(
    current: AuthenticatedAdministrator,
    sessionId: string,
    context: RequestContext,
  ): Promise<void> {
    if (!isUuid(sessionId)) throw sessionNotFound();
    const session = await this.prisma.adminSession.findFirst({
      where: { id: sessionId, administratorId: current.id },
      select: { id: true },
    });
    if (!session) throw sessionNotFound();
    if (session.id === current.sessionId) throw cannotSignOutCurrentSession();

    const { count } = await this.prisma.adminSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: SESSION_REVOKED_REASONS.signedOutByOwner },
    });
    if (count === 0) return;
    await this.audit.record({
      action: ADMIN_ACCOUNT_AUDIT.sessionSignedOut,
      outcome: AuditOutcome.SUCCESS,
      administratorId: current.id,
      email: current.email,
      context,
      metadata: { sessionId: session.id },
    });
  }

  /** Signs out every session except the one making the request. */
  async signOutOthers(
    current: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<{ signedOutCount: number }> {
    const { count } = await this.prisma.adminSession.updateMany({
      where: { administratorId: current.id, revokedAt: null, id: { not: current.sessionId } },
      data: { revokedAt: new Date(), revokedReason: SESSION_REVOKED_REASONS.signedOutByOwner },
    });
    if (count > 0) {
      await this.audit.record({
        action: ADMIN_ACCOUNT_AUDIT.otherSessionsSignedOut,
        outcome: AuditOutcome.SUCCESS,
        administratorId: current.id,
        email: current.email,
        context,
        metadata: { signedOutCount: count },
      });
    }
    return { signedOutCount: count };
  }
}

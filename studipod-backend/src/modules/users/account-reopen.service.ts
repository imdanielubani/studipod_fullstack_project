import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  AuditOutcome,
  DeactivationRequestStatus,
  UserStatus,
  type User,
} from '../../database/prisma/generated/client';
import { AuditLogService } from '../admin/audit-logs/audit-log.service';
import { AccountEmails } from './account-emails';

export const ACCOUNT_REOPENED_AUDIT = 'admin.users.account_reopened';

/**
 * A closed account (approved deactivation) reopens when its owner logs in before it is
 * erased. Called after the password or SSO check passed, before the status check.
 */
@Injectable()
export class AccountReopenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly emails: AccountEmails,
  ) {}

  /** The user as it is now, and whether this log-in reopened it. */
  async reopenIfClosed(
    user: User,
    now: Date = new Date(),
  ): Promise<{ user: User; reopened: boolean }> {
    if (user.status !== UserStatus.DEACTIVATED) return { user, reopened: false };
    const request = await this.prisma.userDeactivationRequest.findUnique({
      where: { userId: user.id },
    });
    const isStillKept =
      request?.status === DeactivationRequestStatus.APPROVED &&
      request.eraseAt !== null &&
      request.eraseAt > now;
    if (!isStillKept) return { user, reopened: false };

    const [reopened] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { status: UserStatus.ACTIVE, restrictedAt: null, restrictionReason: null },
      }),
      this.prisma.userDeactivationRequest.delete({ where: { userId: user.id } }),
    ]);
    await this.audit.recordSafely({
      action: ACCOUNT_REOPENED_AUDIT,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId: user.id },
    });
    this.emails.accountReopened(reopened);
    return { user: reopened, reopened: true };
  }
}

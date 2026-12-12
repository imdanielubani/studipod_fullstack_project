import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../database/prisma.service';
import {
  AuditOutcome,
  DeactivationRequestStatus,
  UserStatus,
} from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { AuditLogService } from '../admin/audit-logs/audit-log.service';

/** Accounts erased per run, so one run stays short. */
const BATCH_SIZE = 100;

export const ACCOUNT_ERASED_AUDIT = 'admin.users.account_erased';

/**
 * Erases accounts whose approved deactivation passed its 30 days without the person
 * signing in again: the account and its conversations go (both people's messages in them),
 * with the profile photo and the files sent in those conversations. Runs every hour;
 * deleting is idempotent, so overlapping runs on several instances are harmless.
 */
@Injectable()
export class AccountErasureService {
  private readonly logger = new Logger(AccountErasureService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly audit: AuditLogService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async eraseDueAccounts(now: Date = new Date()): Promise<number> {
    const due = await this.prisma.userDeactivationRequest.findMany({
      where: {
        status: DeactivationRequestStatus.APPROVED,
        eraseAt: { lte: now },
        user: { status: UserStatus.DEACTIVATED },
      },
      select: { userId: true, user: { select: { photoKey: true } } },
      take: BATCH_SIZE,
    });
    let erased = 0;
    for (const { userId, user } of due) {
      // Read before the delete: the conversations' messages and files go with the account.
      const files = await this.prisma.messageAttachment.findMany({
        where: { message: { conversation: { OR: [{ userAId: userId }, { userBId: userId }] } } },
        select: { storageKey: true },
      });
      const { count } = await this.prisma.user.deleteMany({
        where: { id: userId, status: UserStatus.DEACTIVATED },
      });
      if (count === 0) continue;
      erased += 1;
      if (user.photoKey) await this.storage.deletePublicObjectSafely(user.photoKey);
      for (const file of files) await this.storage.deletePrivateObjectSafely(file.storageKey);
      await this.audit.recordSafely({
        action: ACCOUNT_ERASED_AUDIT,
        outcome: AuditOutcome.SUCCESS,
        metadata: { userId },
      });
    }
    if (erased > 0) this.logger.log(`Erased ${erased} deactivated account(s).`);
    return erased;
  }
}

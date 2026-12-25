import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../database/prisma.service';
import {
  AuditOutcome,
  DeactivationRequestStatus,
  GroupMemberRole,
  StudyGroupEventKind,
  StudyGroupStatus,
  UserStatus,
  type Prisma,
} from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { AuditLogService } from '../admin/audit-logs/audit-log.service';
import { deleteGroupIn, lockGroupIn, transferOwnershipIn } from '../groups/group-lifecycle';
import { ROLE_TO_API, successorOf } from '../groups/group-rules';

/** Accounts erased per run, so one run stays short. */
const BATCH_SIZE = 100;

export const ACCOUNT_ERASED_AUDIT = 'admin.users.account_erased';

const CLOSED_REASON = 'The group admin’s account was closed.';
/** Deleting an account cascades through many tables. */
const ERASE_TRANSACTION = { timeout: 30_000 };

/**
 * Erases accounts whose approved deactivation passed its 30 days without the person
 * signing in again: the account and its conversations go (both people's messages in them),
 * with their messages in study groups, the profile photo and the files of all those messages.
 * Study groups they own pass to the longest-standing moderator, else the longest-standing
 * member, or are deleted when nobody else is in them. Resources they added to the Resource
 * library are deleted with their files, and their downloads and reports go too. Runs every hour;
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
        where: {
          message: {
            OR: [
              { conversation: { OR: [{ userAId: userId }, { userBId: userId }] } },
              { senderId: userId },
            ],
          },
        },
        select: { storageKey: true },
      });
      const exports = await this.prisma.userDataExport.findMany({
        where: { userId, objectKey: { not: null } },
        select: { objectKey: true },
      });
      // Resource library uploads (and unfinished uploads) go with the account, like feed posts.
      const resourceFiles = [
        ...(await this.prisma.resource.findMany({
          where: { uploaderId: userId },
          select: { fileKey: true },
        })),
        ...(await this.prisma.resourceUpload.findMany({
          where: { ownerId: userId },
          select: { fileKey: true },
        })),
      ];
      if (!(await this.eraseWithGroups(userId, now))) continue;
      erased += 1;
      if (user.photoKey) await this.storage.deletePublicObjectSafely(user.photoKey);
      for (const file of files) await this.storage.deletePrivateObjectSafely(file.storageKey);
      for (const { fileKey } of resourceFiles)
        await this.storage.deletePrivateObjectSafely(fileKey);
      // Download your data files go with the account.
      for (const { objectKey } of exports) {
        if (objectKey) await this.storage.deletePrivateObjectSafely(objectKey);
      }
      await this.audit.recordSafely({
        action: ACCOUNT_ERASED_AUDIT,
        outcome: AuditOutcome.SUCCESS,
        metadata: { userId },
      });
    }
    if (erased > 0) this.logger.log(`Erased ${erased} deactivated account(s).`);
    return erased;
  }

  /**
   * In one transaction: the account is locked and checked to be still closed, each group they
   * own is handed on (or deleted when nobody else is in it) under the group's lock, and the
   * account is deleted. Logging in again meanwhile leaves everything as it was.
   */
  private async eraseWithGroups(userId: string, now: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id::text AS id FROM users
        WHERE id = ${userId}::uuid AND status = 'DEACTIVATED'
        FOR UPDATE`;
      if (locked.length === 0) return false;
      const owned = await tx.groupMember.findMany({
        where: {
          userId,
          role: GroupMemberRole.OWNER,
          group: { status: { not: StudyGroupStatus.DELETED } },
        },
        select: { groupId: true },
      });
      for (const { groupId } of owned) await this.handOnIn(tx, userId, groupId, now);
      const { count } = await tx.user.deleteMany({
        where: { id: userId, status: UserStatus.DEACTIVATED },
      });
      return count > 0;
    }, ERASE_TRANSACTION);
  }

  /** The group goes to its successor, or is deleted when they were alone in it. */
  private async handOnIn(
    tx: Prisma.TransactionClient,
    userId: string,
    groupId: string,
    now: Date,
  ): Promise<void> {
    await lockGroupIn(tx, groupId);
    const members = await tx.groupMember.findMany({
      where: { groupId },
      select: { userId: true, role: true, joinedAt: true },
    });
    const successor = successorOf(
      members.map((member) => ({ ...member, role: ROLE_TO_API[member.role] })),
    );
    if (successor) {
      await transferOwnershipIn(tx, groupId, userId, successor.userId);
      await tx.studyGroupEvent.create({
        data: {
          groupId,
          kind: StudyGroupEventKind.OWNERSHIP_TRANSFERRED,
          subjectId: successor.userId,
          reason: CLOSED_REASON,
        },
      });
    } else if (await deleteGroupIn(tx, groupId, now)) {
      await tx.studyGroupEvent.create({
        data: { groupId, kind: StudyGroupEventKind.DELETED, reason: CLOSED_REASON },
      });
    }
  }
}

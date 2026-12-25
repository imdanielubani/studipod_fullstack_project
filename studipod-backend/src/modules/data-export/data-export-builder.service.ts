import { Injectable, Logger } from '@nestjs/common';
import { generateOpaqueToken } from '../../common/utils/secure-token';
import { PrismaService } from '../../database/prisma.service';
import { AuditOutcome, DataExportStatus, UserStatus } from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { AuditLogService } from '../admin/audit-logs/audit-log.service';
import { formatEmailDate } from '../email/content/format';
import { EmailContentService } from '../email/email-content.service';
import { EmailService } from '../email/email.service';
import { exportDocument, type ExportRecords } from './data-export-document';
import { DATA_EXPORT_AUDIT, DATA_EXPORT_RULES as RULES } from './data-export.constants';

const NAME = { select: { firstName: true, lastName: true } } as const;

/** What happened to one request. */
export type BuildOutcome = 'ready' | 'skipped' | 'failed';

/**
 * Builds Download your data in the worker: reads everything the candidate's data covers,
 * writes one JSON file to the private bucket under a random key, and emails a signed link
 * that lasts 7 days. Neither the contents nor the link is ever logged. The hourly sweep
 * builds requests the queue lost and deletes files whose 7 days are up.
 */
@Injectable()
export class DataExportBuilder {
  private readonly logger = new Logger(DataExportBuilder.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly content: EmailContentService,
    private readonly mailer: EmailService,
    private readonly audit: AuditLogService,
  ) {}

  /**
   * Builds one waiting request. Throws on a storage or database problem so the queue retries;
   * `isLastAttempt` marks it failed first, so the candidate can ask again.
   */
  async build(
    exportId: string,
    isLastAttempt = true,
    now: Date = new Date(),
  ): Promise<BuildOutcome> {
    const request = await this.prisma.userDataExport.findUnique({
      where: { id: exportId },
      include: { user: { select: { id: true, email: true, firstName: true, status: true } } },
    });
    if (!request || request.status !== DataExportStatus.PENDING) return 'skipped';
    if (request.user.status !== UserStatus.ACTIVE || !this.storage.isPrivateConfigured()) {
      await this.markFailed(exportId, request.userId, now);
      return 'failed';
    }

    try {
      const body = Buffer.from(
        JSON.stringify(exportDocument(await this.records(request.userId), now), null, 2),
        'utf8',
      );
      const objectKey = `${RULES.keyPrefix}${generateOpaqueToken()}.json`;
      await this.storage.putPrivateObject({ key: objectKey, body, contentType: RULES.contentType });
      const link = await this.storage.signedPrivateDownloadUrl(
        objectKey,
        { fileName: RULES.fileName, contentType: RULES.contentType },
        RULES.linkTtlSeconds,
        now,
      );
      const { count } = await this.prisma.userDataExport.updateMany({
        where: { id: exportId, status: DataExportStatus.PENDING },
        data: {
          status: DataExportStatus.READY,
          readyAt: now,
          expiresAt: link.expiresAt,
          objectKey,
          sizeBytes: body.length,
        },
      });
      if (count === 0) {
        // Another run finished it first: drop this copy.
        await this.storage.deletePrivateObjectSafely(objectKey);
        return 'skipped';
      }
      const message = await this.content.compose(
        'candidate.data-export-ready',
        request.user.email,
        {
          firstName: request.user.firstName,
          expiresOn: formatEmailDate(link.expiresAt),
          link: link.url,
        },
      );
      this.mailer.sendInBackground(message);
      await this.audit.recordSafely({
        action: DATA_EXPORT_AUDIT.ready,
        outcome: AuditOutcome.SUCCESS,
        metadata: { userId: request.userId, exportId, sizeBytes: body.length },
      });
      return 'ready';
    } catch (error: unknown) {
      this.logger.warn(
        `Data export ${exportId} could not be built: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      if (isLastAttempt) await this.markFailed(exportId, request.userId, now);
      throw error;
    }
  }

  /** Hourly: builds requests the queue lost, and deletes files whose link has run out. */
  async sweep(now: Date = new Date()): Promise<{ built: number; expired: number }> {
    const stale = await this.prisma.userDataExport.findMany({
      where: {
        status: DataExportStatus.PENDING,
        requestedAt: { lte: new Date(now.getTime() - RULES.staleAfterMs) },
      },
      select: { id: true },
      orderBy: { requestedAt: 'asc' },
      take: RULES.sweepBatchSize,
    });
    let built = 0;
    for (const { id } of stale) {
      const outcome = await this.build(id, true, now).catch(() => 'failed' as const);
      if (outcome === 'ready') built += 1;
    }

    const due = await this.prisma.userDataExport.findMany({
      where: { status: DataExportStatus.READY, expiresAt: { lte: now } },
      select: { id: true, objectKey: true },
      take: RULES.sweepBatchSize * 5,
    });
    for (const { id, objectKey } of due) {
      if (objectKey) await this.storage.deletePrivateObjectSafely(objectKey);
      await this.prisma.userDataExport.updateMany({
        where: { id, status: DataExportStatus.READY },
        data: { status: DataExportStatus.EXPIRED, objectKey: null },
      });
    }
    return { built, expired: due.length };
  }

  private async markFailed(exportId: string, userId: string, now: Date): Promise<void> {
    await this.prisma.userDataExport.updateMany({
      where: { id: exportId, status: DataExportStatus.PENDING },
      data: { status: DataExportStatus.FAILED, failedAt: now },
    });
    await this.audit.recordSafely({
      action: DATA_EXPORT_AUDIT.failed,
      outcome: AuditOutcome.FAILURE,
      metadata: { userId, exportId },
    });
  }

  /** Everything the file covers, each read limited to this candidate. */
  private async records(userId: string): Promise<ExportRecords> {
    const [user, partnerships, conversations, messagesSent] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        include: {
          onboarding: { select: { answers: true, completedSteps: true, finishedAt: true } },
          identities: {
            select: { provider: true, email: true, createdAt: true, lastUsedAt: true },
          },
          notificationPrefs: { select: { group: true, email: true, push: true } },
          notificationSetting: { select: { quietStart: true, quietEnd: true } },
          preferences: {
            select: {
              language: true,
              timeFormat: true,
              dateFormat: true,
              weekStart: true,
              secondTimeZone: true,
              cookiePreferences: true,
              cookieAnalytics: true,
              consentUpdatedAt: true,
              updatedAt: true,
            },
          },
          consentRecords: {
            orderBy: { createdAt: 'asc' },
            select: { preferences: true, analytics: true, source: true, createdAt: true },
          },
          deactivationRequest: {
            select: {
              reason: true,
              details: true,
              status: true,
              requestedAt: true,
              decidedAt: true,
              declineMessage: true,
            },
          },
          requestsSent: {
            select: {
              examId: true,
              note: true,
              status: true,
              createdAt: true,
              respondedAt: true,
              recipient: NAME,
            },
          },
          requestsReceived: {
            select: {
              examId: true,
              note: true,
              status: true,
              createdAt: true,
              respondedAt: true,
              sender: NAME,
            },
          },
          blocksMade: { select: { source: true, createdAt: true, blocked: NAME } },
          sessionSeats: {
            select: {
              role: true,
              response: true,
              respondedAt: true,
              leftAt: true,
              session: {
                select: {
                  id: true,
                  title: true,
                  subject: true,
                  examId: true,
                  kind: true,
                  status: true,
                  startsAt: true,
                  endsAt: true,
                  minutes: true,
                  message: true,
                  cancelledAt: true,
                  cancelMessage: true,
                  organiser: NAME,
                  participants: { select: { userId: true, user: NAME } },
                },
              },
            },
          },
          groupMemberships: {
            select: {
              role: true,
              joinedAt: true,
              group: {
                select: {
                  id: true,
                  name: true,
                  description: true,
                  examId: true,
                  visibility: true,
                  status: true,
                  createdById: true,
                },
              },
            },
          },
          notifications: {
            select: { type: true, data: true, readAt: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
          },
          supportTickets: {
            select: {
              number: true,
              topic: true,
              status: true,
              subject: true,
              message: true,
              relatedSession: true,
              createdAt: true,
              resolvedAt: true,
            },
          },
          reportsMade: {
            select: {
              reason: true,
              details: true,
              source: true,
              status: true,
              createdAt: true,
              reported: NAME,
            },
          },
          groupReportsMade: {
            select: {
              reason: true,
              details: true,
              status: true,
              createdAt: true,
              group: { select: { name: true } },
            },
          },
          resources: {
            orderBy: { createdAt: 'asc' },
            select: {
              title: true,
              description: true,
              fileType: true,
              sizeBytes: true,
              originalFileName: true,
              status: true,
              downloadCount: true,
              createdAt: true,
              editedAt: true,
              exam: { select: { name: true } },
              category: { select: { name: true } },
            },
          },
          resourceDownloads: {
            orderBy: { createdAt: 'asc' },
            select: { createdAt: true, resource: { select: { title: true } } },
          },
          resourceReports: {
            select: {
              reason: true,
              details: true,
              status: true,
              createdAt: true,
              resource: { select: { title: true } },
            },
          },
          moderationAppeals: {
            select: {
              number: true,
              message: true,
              status: true,
              createdAt: true,
              answeredAt: true,
            },
          },
        },
      }),
      this.prisma.partnership.findMany({
        where: { OR: [{ userAId: userId }, { userBId: userId }] },
        select: { createdAt: true, endedAt: true, userAId: true, userA: NAME, userB: NAME },
      }),
      this.prisma.conversation.findMany({
        where: {
          OR: [{ userAId: userId }, { userBId: userId }, { members: { some: { userId } } }],
        },
        select: {
          id: true,
          createdAt: true,
          userAId: true,
          userA: NAME,
          userB: NAME,
          group: { select: { name: true } },
        },
      }),
      this.prisma.message.findMany({
        where: { senderId: userId },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          conversationId: true,
          body: true,
          createdAt: true,
          editedAt: true,
          deletedAt: true,
          removedAt: true,
          replyToId: true,
          attachment: { select: { fileName: true, contentType: true, sizeBytes: true } },
        },
      }),
    ]);
    return {
      user,
      onboarding: user.onboarding,
      identities: user.identities,
      notificationPreferences: user.notificationPrefs,
      quietHours: user.notificationSetting,
      preferences: user.preferences,
      consentRecords: user.consentRecords,
      partnerships,
      requestsSent: user.requestsSent,
      requestsReceived: user.requestsReceived,
      blocks: user.blocksMade,
      sessionSeats: user.sessionSeats,
      conversations,
      messagesSent,
      groupMemberships: user.groupMemberships,
      notifications: user.notifications,
      supportTickets: user.supportTickets,
      reportsMade: user.reportsMade,
      groupReportsMade: user.groupReportsMade,
      resourcesAdded: user.resources,
      resourceDownloads: user.resourceDownloads,
      resourceReportsMade: user.resourceReports,
      appeals: user.moderationAppeals,
      deactivationRequest: user.deactivationRequest,
    };
  }
}

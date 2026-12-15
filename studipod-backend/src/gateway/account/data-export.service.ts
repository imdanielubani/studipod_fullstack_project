import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  AuditOutcome,
  DataExportStatus,
  type UserDataExport,
} from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import { DATA_EXPORT_RULES } from '../../modules/data-export/data-export.constants';
import { NotificationsProducer } from '../../queues/producers/notifications.producer';
import { ACCOUNT_AUDIT, ACCOUNT_RULES as RULES } from './account.constants';
import { dataExportTooSoon, dataExportUnavailable } from './account.errors';

export type DataExportState = 'none' | 'preparing' | 'ready' | 'failed' | 'expired';

/** Settings › Download your data. */
export interface DataExportView {
  readonly status: DataExportState;
  readonly requestedAt: string | null;
  readonly readyAt: string | null;
  /** When the file and its link stop working. */
  readonly expiresAt: string | null;
  readonly sizeBytes: number | null;
  /** When another request is allowed (a day after the last); null when it is now. */
  readonly nextRequestAt: string | null;
  /** A short-lived link to the file while it is ready. */
  readonly download: { readonly url: string; readonly expiresAt: string } | null;
}

const STATE: Readonly<Record<DataExportStatus, DataExportState>> = {
  [DataExportStatus.PENDING]: 'preparing',
  [DataExportStatus.READY]: 'ready',
  [DataExportStatus.FAILED]: 'failed',
  [DataExportStatus.EXPIRED]: 'expired',
};

/** The state a request shows: a ready file whose time is up reads as expired. */
export function exportState(
  latest: Pick<UserDataExport, 'status' | 'expiresAt'> | null,
  now: Date,
): DataExportState {
  if (!latest) return 'none';
  if (latest.status === DataExportStatus.READY && latest.expiresAt && latest.expiresAt <= now) {
    return 'expired';
  }
  return STATE[latest.status];
}

/** A day after the last request, or null when a new one is allowed now. */
export function nextRequestAt(
  latest: Pick<UserDataExport, 'requestedAt'> | null,
  now: Date,
): Date | null {
  if (!latest) return null;
  const next = new Date(latest.requestedAt.getTime() + RULES.dataExportCooldownMs);
  return next > now ? next : null;
}

/**
 * Download your data: at most one request a day. The worker builds a JSON file of the
 * candidate's own data, keeps it privately for 7 days and emails a signed link; this page
 * shows the latest request and, while it is ready, a short-lived link.
 */
@Injectable()
export class DataExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly producer: NotificationsProducer,
    private readonly audit: AuditLogService,
  ) {}

  async current(userId: string, now: Date = new Date()): Promise<DataExportView> {
    return this.view(await this.latest(userId), now);
  }

  async request(userId: string, now: Date = new Date()): Promise<DataExportView> {
    if (!this.storage.isPrivateConfigured()) throw dataExportUnavailable();
    const created = await this.prisma.$transaction(async (tx) => {
      // One request at a time per candidate, even from two tabs at once.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`data-export:${userId}`}))`;
      const latest = await tx.userDataExport.findFirst({
        where: { userId },
        orderBy: { requestedAt: 'desc' },
      });
      const next = nextRequestAt(latest, now);
      if (next) throw dataExportTooSoon(next);
      return tx.userDataExport.create({ data: { userId, requestedAt: now } });
    });
    // If the queue can't be reached, the hourly sweep builds it.
    await this.producer.dataExport({ exportId: created.id });
    await this.audit.recordSafely({
      action: ACCOUNT_AUDIT.dataExportRequested,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId, exportId: created.id },
    });
    return this.view(created, now);
  }

  private latest(userId: string): Promise<UserDataExport | null> {
    return this.prisma.userDataExport.findFirst({
      where: { userId },
      orderBy: { requestedAt: 'desc' },
    });
  }

  private async view(latest: UserDataExport | null, now: Date): Promise<DataExportView> {
    const status = exportState(latest, now);
    const next = nextRequestAt(latest, now);
    const download =
      status === 'ready' && latest?.objectKey && this.storage.isPrivateConfigured()
        ? await this.storage.signedPrivateDownloadUrl(
            latest.objectKey,
            { fileName: DATA_EXPORT_RULES.fileName, contentType: DATA_EXPORT_RULES.contentType },
            RULES.dataExportPageLinkTtlSeconds,
            now,
          )
        : null;
    return {
      status,
      requestedAt: latest?.requestedAt.toISOString() ?? null,
      readyAt: latest?.readyAt?.toISOString() ?? null,
      expiresAt: latest?.expiresAt?.toISOString() ?? null,
      sizeBytes: status === 'ready' ? (latest?.sizeBytes ?? null) : null,
      nextRequestAt: next?.toISOString() ?? null,
      download: download
        ? { url: download.url, expiresAt: download.expiresAt.toISOString() }
        : null,
    };
  }
}

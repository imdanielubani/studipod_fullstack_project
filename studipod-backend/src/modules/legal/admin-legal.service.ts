import { Injectable, Logger } from '@nestjs/common';
import type { RequestContext } from '../../common/utils/request-context';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { NotificationsProducer } from '../../queues/producers/notifications.producer';
import type { AuthenticatedAdministrator } from '../authentication/admin/admin-session.service';
import { AuditLogService, AuditOutcome } from '../admin/audit-logs/audit-log.service';
import { LegalChallengesService, type LegalChallengeView } from './legal-challenges.service';
import {
  LEGAL_ANNOUNCEMENT,
  LEGAL_AUDIT as AUDIT,
  LEGAL_RULES as RULES,
  NOTIFIABLE_LEGAL_KEYS,
  isLegalKey,
  type LegalKey,
} from './legal.constants';
import {
  bodyTooLarge,
  cannotNotify,
  documentNotFound,
  draftChanged,
  legalNotAllowed,
  nothingToPublish,
  versionNotFound,
} from './legal.errors';
import {
  adminDetail,
  adminSummary,
  bodyBytes,
  legalOrder,
  normaliseBody,
  versionDetailView,
  versionView,
  type AdminLegalDetailView,
  type AdminLegalSummaryView,
  type DocumentRow,
  type LegalVersionDetailView,
  type LegalVersionPage,
} from './legal-views';

type Admin = AuthenticatedAdministrator;

export interface DraftInput {
  readonly title: string;
  readonly body: string;
  /** The revision the editor started from; a different current one means someone else saved. */
  readonly revision?: number;
}

export interface PublishInput {
  readonly revision: number;
  readonly note?: string;
  readonly notifyUsers?: boolean;
}

/** What a publish challenge carries out once the code is right. */
interface PublishPayload {
  readonly documentKey: LegalKey;
  readonly revision: number;
  readonly note: string | null;
  readonly notifyUsers: boolean;
}

const NAME = { select: { firstName: true, lastName: true } } as const;
const DOCUMENT_INCLUDE = {
  draftUpdatedBy: NAME,
  versions: { orderBy: { version: 'desc' }, take: 1, include: { publishedBy: NAME } },
} satisfies Prisma.LegalDocumentInclude;

const MANAGE = ['legal.view', 'legal.manage'] as const;

/**
 * Admin & Security › Legal documents: drafts anyone with legal.manage can save, publishing
 * with an emailed code (each publish adds a version that never changes), the version history
 * and restoring an old version into the draft. Every change is audited.
 */
@Injectable()
export class AdminLegalService {
  private readonly logger = new Logger(AdminLegalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly challenges: LegalChallengesService,
    private readonly producer: NotificationsProducer,
  ) {}

  async list(): Promise<AdminLegalSummaryView[]> {
    const rows = await this.prisma.legalDocument.findMany({ include: DOCUMENT_INCLUDE });
    return rows
      .filter((row) => isLegalKey(row.key))
      .sort((a, b) => legalOrder(a.key) - legalOrder(b.key))
      .map((row) => adminSummary(row));
  }

  async get(key: string): Promise<AdminLegalDetailView> {
    return adminDetail(await this.row(key));
  }

  async saveDraft(
    admin: Admin,
    key: string,
    input: DraftInput,
    context: RequestContext,
  ): Promise<AdminLegalDetailView> {
    const current = await this.row(key);
    const body = normaliseBody(input.body);
    const bytes = bodyBytes(body);
    if (bytes > RULES.bodyMaxBytes) throw bodyTooLarge(bytes);
    const title = input.title.trim();
    const expected = input.revision ?? current.draftRevision;
    if (title === current.draftTitle && body === current.draftBody) return adminDetail(current);
    const { count } = await this.prisma.legalDocument.updateMany({
      where: { key: current.key, draftRevision: expected },
      data: {
        draftTitle: title,
        draftBody: body,
        draftRevision: { increment: 1 },
        draftUpdatedAt: new Date(),
        draftUpdatedById: admin.id,
      },
    });
    if (count === 0) throw draftChanged(current.draftRevision);
    await this.record(admin, AUDIT.draftSaved, context, {
      documentKey: current.key,
      title,
      bodyBytes: bytes,
      titleChanged: title !== current.draftTitle,
    });
    return this.get(current.key);
  }

  /** Emails the code. The draft must differ from what candidates read and be unchanged since. */
  async startPublish(
    admin: Admin,
    key: string,
    input: PublishInput,
    context: RequestContext,
  ): Promise<LegalChallengeView> {
    const row = await this.row(key);
    if (row.draftRevision !== input.revision) throw draftChanged(row.draftRevision);
    if (adminSummary(row).status === 'published') throw nothingToPublish();
    const notifyUsers = input.notifyUsers === true;
    if (notifyUsers && !NOTIFIABLE_LEGAL_KEYS.has(row.key as LegalKey)) throw cannotNotify();
    const next = (row.versions[0]?.version ?? 0) + 1;
    const payload: PublishPayload = {
      documentKey: row.key as LegalKey,
      revision: row.draftRevision,
      note: input.note?.trim() || null,
      notifyUsers,
    };
    return this.challenges.start(
      admin,
      { ...payload },
      `publishing version ${next} of the ${row.draftTitle}`,
      context,
    );
  }

  resendCode(admin: Admin, challengeId: string): Promise<LegalChallengeView> {
    return this.challenges.resend(admin, challengeId);
  }

  /** Checks the code, then publishes. Permissions and the draft revision are checked again. */
  async confirmPublish(
    admin: Admin,
    challengeId: string,
    code: string,
    context: RequestContext,
  ): Promise<AdminLegalDetailView> {
    const challenge = await this.challenges.verify(admin, challengeId, code, context);
    if (MANAGE.some((permission) => !admin.permissions.includes(permission))) {
      throw legalNotAllowed();
    }
    const payload = challenge.payload as unknown as PublishPayload;
    const published = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT key FROM legal_documents WHERE key = ${payload.documentKey} FOR UPDATE`;
      const row = await tx.legalDocument.findUnique({
        where: { key: payload.documentKey },
        include: DOCUMENT_INCLUDE,
      });
      if (!row) throw documentNotFound();
      if (row.draftRevision !== payload.revision) throw draftChanged(row.draftRevision);
      if (adminSummary(row).status === 'published') throw nothingToPublish();
      const version = (row.versions[0]?.version ?? 0) + 1;
      await tx.legalDocumentVersion.create({
        data: {
          documentKey: row.key,
          version,
          title: row.draftTitle,
          body: row.draftBody,
          note: payload.note,
          restoredFrom: row.draftRestoredFrom,
          usersNotified: payload.notifyUsers,
          publishedById: admin.id,
        },
      });
      await tx.legalDocument.update({
        where: { key: row.key },
        data: { draftRestoredFrom: null },
      });
      return { version, title: row.draftTitle, bytes: bodyBytes(row.draftBody) };
    });
    const announcementId = payload.notifyUsers
      ? await this.announce(admin, payload.documentKey)
      : null;
    await this.record(admin, AUDIT.published, context, {
      documentKey: payload.documentKey,
      title: published.title,
      version: published.version,
      bodyBytes: published.bytes,
      notifyUsers: payload.notifyUsers,
      ...(announcementId ? { announcementId } : {}),
      note: payload.note,
    });
    return this.get(payload.documentKey);
  }

  async versions(key: string, page: number, pageSize: number): Promise<LegalVersionPage> {
    const row = await this.row(key);
    const current = row.versions[0]?.version ?? null;
    const [total, items] = await Promise.all([
      this.prisma.legalDocumentVersion.count({ where: { documentKey: row.key } }),
      this.prisma.legalDocumentVersion.findMany({
        where: { documentKey: row.key },
        orderBy: { version: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { publishedBy: NAME },
      }),
    ]);
    return { items: items.map((item) => versionView(item, current)), total, page, pageSize };
  }

  async version(key: string, version: number): Promise<LegalVersionDetailView> {
    const row = await this.row(key);
    const found = await this.findVersion(row.key, version);
    return versionDetailView(found, row.versions[0]?.version ?? null);
  }

  /** Copies an old version into the draft (nothing changes for candidates until published). */
  async restore(
    admin: Admin,
    key: string,
    version: number,
    revision: number | undefined,
    context: RequestContext,
  ): Promise<AdminLegalDetailView> {
    const row = await this.row(key);
    const found = await this.findVersion(row.key, version);
    const { count } = await this.prisma.legalDocument.updateMany({
      where: { key: row.key, draftRevision: revision ?? row.draftRevision },
      data: {
        draftTitle: found.title,
        draftBody: found.body,
        draftRevision: { increment: 1 },
        draftRestoredFrom: found.version,
        draftUpdatedAt: new Date(),
        draftUpdatedById: admin.id,
      },
    });
    if (count === 0) throw draftChanged(row.draftRevision);
    await this.record(admin, AUDIT.restored, context, {
      documentKey: row.key,
      title: found.title,
      version: found.version,
    });
    return this.get(row.key);
  }

  private async row(key: string): Promise<DocumentRow> {
    const row = isLegalKey(key)
      ? await this.prisma.legalDocument.findUnique({ where: { key }, include: DOCUMENT_INCLUDE })
      : null;
    if (!row) throw documentNotFound();
    return row;
  }

  private async findVersion(key: string, version: number) {
    const found = Number.isSafeInteger(version)
      ? await this.prisma.legalDocumentVersion.findUnique({
          where: { documentKey_version: { documentKey: key, version } },
          include: { publishedBy: NAME },
        })
      : null;
    if (!found) throw versionNotFound();
    return found;
  }

  /**
   * Tells every active candidate through the announcement pipeline (in-app and email),
   * starting now or, when another announcement went out in the last 10 minutes, as soon as
   * it may. Returns its id, or null when it couldn't be saved (the publish still stands).
   */
  private async announce(admin: Admin, key: LegalKey): Promise<string | null> {
    const words = LEGAL_ANNOUNCEMENT[key];
    if (!words) return null;
    const now = new Date();
    try {
      const row = await this.prisma.announcement.create({
        data: {
          title: words.title,
          body: words.body,
          push: false,
          email: true,
          status: 'scheduled',
          scheduledAt: now,
          createdById: admin.id,
          // No code of its own: the publish was confirmed with one.
          codeDigest: 'legal-document-update',
          codeExpiresAt: now,
          resendAvailableAt: now,
          attemptsRemaining: 0,
          expiresAt: now,
          confirmedAt: now,
        },
        select: { id: true },
      });
      const queued = await this.producer.announcementStart({ announcementId: row.id }, now, now);
      if (!queued)
        this.logger.warn(`Legal update ${row.id}: start not queued; the sweep starts it`);
      return row.id;
    } catch (error: unknown) {
      this.logger.error(`Couldn’t announce the ${key} update`, error as Error);
      return null;
    }
  }

  private record(
    admin: Admin,
    action: string,
    context: RequestContext,
    metadata: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.recordSafely({
      action,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata,
    });
  }
}

import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import {
  attachmentView,
  ATTACHMENT_SELECT,
  signedLinks,
  type AttachmentView,
} from '../../messaging/message-attachment-views';
import type {
  ModerationCase,
  ModerationChallenge,
} from '../../../database/prisma/generated/client';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { ModerationEmails } from '../../moderation/moderation-emails';
import {
  MODERATION_AUDIT as AUDIT,
  MODERATION_RULES as RULES,
  caseNumber,
} from '../../moderation/moderation.constants';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { SUPER_ADMIN_ROLE } from '../permissions/permission-catalogue';
import { fullName } from '../users/admin-users-present';
import { accessRequired, caseNotFound, invalidState } from './admin-moderation.errors';
import {
  AdminModerationChallengesService,
  type ChallengeView,
} from './admin-moderation-challenges.service';
import { adminRef, type AdminRef } from './admin-moderation-views';

export interface ReportedMessagesView {
  readonly expiresAt: string;
  readonly messages: {
    readonly id: string;
    readonly from: AdminRef;
    /** The current text, even when the sender deleted it for everyone. Null when removed. */
    readonly text: string | null;
    readonly at: string;
    readonly conversationId: string;
    /** When the sender last edited it; null if never. */
    readonly editedAt: string | null;
    /** When the sender deleted it for everyone; null if they didn't. */
    readonly deletedBySenderAt: string | null;
    /** Its text before each edit, oldest first, with when it was replaced. */
    readonly earlierVersions: { readonly text: string; readonly replacedAt: string }[];
    /** Its file, with a short-lived link, even when deleted for everyone. Null when removed. */
    readonly attachment: AttachmentView | null;
  }[];
}

/**
 * Moderation › Private messages: reading the reported messages of a case takes a reason and
 * an emailed code, lasts 30 minutes, covers only those messages, is audited, and every other
 * Super Admin is emailed.
 */
@Injectable()
export class AdminModerationAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly challenges: AdminModerationChallengesService,
    private readonly emails: ModerationEmails,
    private readonly storage: ObjectStorage,
  ) {}

  async request(
    admin: AuthenticatedAdministrator,
    caseId: string,
    reason: string,
    context: RequestContext,
  ): Promise<{ challenge: ChallengeView }> {
    const record = await this.messagesCase(caseId);
    const phrase = `opening the reported messages on ${caseNumber(record.number)}`;
    const challenge = await this.challenges.start(
      admin,
      record.id,
      'MESSAGE_ACCESS',
      { reason },
      phrase,
      context,
    );
    return { challenge };
  }

  /** After the code: opens 30 minutes of access. */
  async grant(
    admin: AuthenticatedAdministrator,
    challenge: ModerationChallenge,
    context: RequestContext,
  ): Promise<{ access: { expiresAt: string } }> {
    const record = await this.messagesCase(challenge.caseId);
    const payload = challenge.payload as { reason?: unknown } | null;
    const reason = typeof payload?.reason === 'string' ? payload.reason : '';
    const now = new Date();
    const expiresAt = new Date(now.getTime() + RULES.accessMinutes * 60_000);
    await this.prisma.$transaction([
      this.prisma.messageAccessGrant.updateMany({
        where: { caseId: record.id, administratorId: admin.id, endedAt: null },
        data: { endedAt: now },
      }),
      this.prisma.messageAccessGrant.create({
        data: { caseId: record.id, administratorId: admin.id, reason, createdAt: now, expiresAt },
      }),
      this.prisma.moderationCaseEvent.create({
        data: {
          caseId: record.id,
          kind: 'ACCESS_OPENED',
          administratorId: admin.id,
          note: reason,
          createdAt: now,
        },
      }),
    ]);
    await this.audit.record({
      action: AUDIT.accessOpened,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: {
        caseId: record.id,
        case: caseNumber(record.number),
        userId: record.subjectId,
        reason,
        expiresAt: expiresAt.toISOString(),
      },
    });
    await this.tellSuperAdmins(admin, record, reason, expiresAt);
    return { access: { expiresAt: expiresAt.toISOString() } };
  }

  async end(
    admin: AuthenticatedAdministrator,
    caseId: string,
    context: RequestContext,
  ): Promise<void> {
    if (!isUuid(caseId)) throw caseNotFound();
    const record = await this.prisma.moderationCase.findUnique({ where: { id: caseId } });
    if (!record) throw caseNotFound();
    const now = new Date();
    const { count } = await this.prisma.messageAccessGrant.updateMany({
      where: {
        caseId: record.id,
        administratorId: admin.id,
        endedAt: null,
        expiresAt: { gt: now },
      },
      data: { endedAt: now },
    });
    if (count === 0) return;
    await this.prisma.moderationCaseEvent.create({
      data: { caseId: record.id, kind: 'ACCESS_ENDED', administratorId: admin.id, createdAt: now },
    });
    await this.audit.recordSafely({
      action: AUDIT.accessEnded,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { caseId: record.id, case: caseNumber(record.number) },
    });
  }

  /** Only the case's reported messages, oldest first, while access lasts. */
  async messages(admin: AuthenticatedAdministrator, caseId: string): Promise<ReportedMessagesView> {
    if (!isUuid(caseId)) throw caseNotFound();
    const record = await this.prisma.moderationCase.findUnique({
      where: { id: caseId },
      select: { id: true },
    });
    if (!record) throw caseNotFound();
    const now = new Date();
    const grant = await this.prisma.messageAccessGrant.findFirst({
      where: {
        caseId: record.id,
        administratorId: admin.id,
        endedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { expiresAt: 'desc' },
    });
    if (!grant) throw accessRequired();
    const rows = await this.prisma.message.findMany({
      where: { reports: { some: { report: { caseId: record.id } } } },
      include: {
        sender: { select: { id: true, firstName: true, lastName: true } },
        edits: { orderBy: { editedAt: 'asc' }, select: { body: true, editedAt: true } },
        attachment: { select: ATTACHMENT_SELECT },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const files = rows.flatMap((row) => (row.attachment && !row.removedAt ? [row.attachment] : []));
    const links = await signedLinks(this.storage, files, now);
    return {
      expiresAt: grant.expiresAt.toISOString(),
      messages: rows.map((row) => ({
        id: row.id,
        from: adminRef(row.sender),
        text: row.removedAt ? null : row.body,
        at: row.createdAt.toISOString(),
        conversationId: row.conversationId,
        editedAt: row.editedAt?.toISOString() ?? null,
        deletedBySenderAt: row.deletedAt?.toISOString() ?? null,
        earlierVersions: row.removedAt
          ? []
          : row.edits.map((edit) => ({ text: edit.body, replacedAt: edit.editedAt.toISOString() })),
        attachment:
          row.attachment && !row.removedAt
            ? attachmentView(row.attachment, links.get(row.id) ?? null)
            : null,
      })),
    };
  }

  private async messagesCase(caseId: string): Promise<ModerationCase> {
    const record = isUuid(caseId)
      ? await this.prisma.moderationCase.findUnique({ where: { id: caseId } })
      : null;
    if (!record) throw caseNotFound();
    if (record.kind !== 'MESSAGES') throw invalidState('This report has no private messages.');
    return record;
  }

  private async tellSuperAdmins(
    admin: AuthenticatedAdministrator,
    record: ModerationCase,
    reason: string,
    until: Date,
  ): Promise<void> {
    const [me, others] = await Promise.all([
      this.prisma.administrator.findUnique({
        where: { id: admin.id },
        select: { firstName: true, lastName: true },
      }),
      this.prisma.administrator.findMany({
        where: {
          id: { not: admin.id },
          status: 'ACTIVE',
          roles: { some: { role: { key: SUPER_ADMIN_ROLE.key } } },
        },
        select: { email: true, firstName: true },
      }),
    ]);
    const adminName = me ? fullName(me.firstName, me.lastName) : admin.email;
    for (const other of others) {
      this.emails.messagesOpened(other, {
        adminName,
        caseNumber: caseNumber(record.number),
        reason,
        until,
      });
    }
  }
}

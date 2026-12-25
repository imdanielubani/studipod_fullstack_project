import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import {
  AuditOutcome,
  GroupInvitationStatus,
  GroupMemberRole,
  GroupReportStatus,
  ModerationCaseStatus,
  StudyGroupEventKind,
  StudyGroupStatus,
  type Prisma,
} from '../../../database/prisma/generated/client';
import type { RequestContext } from '../../../common/utils/request-context';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { isUuid } from '../../authentication/admin/account/uuid';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import {
  deleteGroupIn,
  lockGroupIn,
  recordRemovalIn,
  removeMemberIn,
  roleIn,
  transferOwnershipIn,
} from '../../groups/group-lifecycle';
import { STATUS_FROM_API, VISIBILITY_FROM_API } from '../../groups/group-rules';
import { ADMIN_GROUPS_AUDIT, GROUP_RULES } from '../../groups/groups.constants';
import { EventNotifications } from '../../notifications/event-notifications.service';
import { NotificationEvents } from '../../notifications/notification-events.service';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { referenceDigits } from '../users/admin-users-present';
import {
  adminEvent,
  adminGroupReport,
  adminMembers,
  adminReport,
  groupRow,
  type AdminGroupDetail,
  type AdminGroupPage,
  type AdminGroupsSummary,
} from './admin-group-views';
import {
  alreadyResolved,
  groupNotFound,
  invalidState,
  memberNotFound,
  reportNotFound,
} from './admin-groups.errors';
import type { AdminGroupsQueryDto } from './dto/admin-groups.dto';

type Admin = AuthenticatedAdministrator;

const OPEN_CASES: ModerationCaseStatus[] = [
  ModerationCaseStatus.SUBMITTED,
  ModerationCaseStatus.UNDER_REVIEW,
  ModerationCaseStatus.ESCALATED,
  ModerationCaseStatus.DECIDED,
];
const PERSON = { select: { id: true, firstName: true, lastName: true, photoKey: true } } as const;
const ADMINISTRATOR = {
  select: { id: true, firstName: true, lastName: true, displayName: true },
} as const;
const OWNER = {
  where: { role: GroupMemberRole.OWNER },
  select: { user: PERSON },
  take: 1,
} as const;

/** Moderation cases about messages in this group's chat. */
const aboutGroup = (groupIds: readonly string[]): Prisma.ModerationCaseWhereInput => ({
  reports: {
    some: {
      messages: { some: { message: { conversation: { groupId: { in: [...groupIds] } } } } },
    },
  },
});

/**
 * Admin Group Management: every study group with its owner, members, reports and history.
 * StudiPod can suspend (read-only), restore, delete, remove a member and change the owner,
 * each with a reason that is audited. Message contents are never returned here.
 */
@Injectable()
export class AdminGroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogue: CatalogueStore,
    private readonly audit: AuditLogService,
    private readonly events: NotificationEvents,
    private readonly notices: EventNotifications,
    private readonly storage: ObjectStorage,
  ) {}

  private readonly photoUrl = (key: string | null): string | null =>
    this.storage.publicUrlOrNull(key);

  /** The Study groups badge: the same count the /admin groups:summary event sends. */
  async summary(): Promise<AdminGroupsSummary> {
    const openReports = await this.prisma.groupReport.count({
      where: { status: GroupReportStatus.OPEN },
    });
    return { openReports };
  }

  async list(query: AdminGroupsQueryDto): Promise<AdminGroupPage> {
    const page = query.page ?? 1;
    const pageSize = GROUP_RULES.adminPageSize;
    const base: Prisma.StudyGroupWhereInput = {
      ...(query.examId ? { examId: query.examId } : {}),
      ...(query.visibility ? { visibility: VISIBILITY_FROM_API[query.visibility] } : {}),
      ...(query.search ? await this.searchWhere(query.search) : {}),
    };
    const where: Prisma.StudyGroupWhereInput = {
      ...base,
      ...(query.status && query.status !== 'all' ? { status: STATUS_FROM_API[query.status] } : {}),
    };
    const [rows, total, byStatus, catalogue] = await Promise.all([
      this.prisma.studyGroup.findMany({
        where,
        select: {
          id: true,
          name: true,
          examId: true,
          visibility: true,
          status: true,
          memberLimit: true,
          createdAt: true,
          members: OWNER,
          _count: { select: { members: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.studyGroup.count({ where }),
      this.prisma.studyGroup.groupBy({ by: ['status'], where: base, _count: { _all: true } }),
      this.catalogue.snapshot(),
    ]);
    const reports = await this.openReportCounts(rows.map((row) => row.id));
    const count = (status: StudyGroupStatus): number =>
      byStatus.find((row) => row.status === status)?._count._all ?? 0;
    return {
      items: rows.map((row) => groupRow(row, catalogue, reports.get(row.id) ?? 0, this.photoUrl)),
      total,
      page,
      pageSize,
      counts: {
        all: count('ACTIVE') + count('SUSPENDED') + count('DELETED'),
        active: count('ACTIVE'),
        suspended: count('SUSPENDED'),
        deleted: count('DELETED'),
      },
    };
  }

  async detail(groupId: string): Promise<AdminGroupDetail> {
    if (!isUuid(groupId)) throw groupNotFound();
    const group = await this.prisma.studyGroup.findUnique({
      where: { id: groupId },
      select: {
        id: true,
        name: true,
        description: true,
        examId: true,
        visibility: true,
        status: true,
        memberLimit: true,
        createdAt: true,
        updatedAt: true,
        suspendedAt: true,
        suspensionReason: true,
        deletedAt: true,
        members: { select: { role: true, joinedAt: true, user: PERSON } },
        _count: {
          select: {
            members: true,
            invitations: { where: { status: GroupInvitationStatus.PENDING } },
          },
        },
        events: {
          select: {
            id: true,
            kind: true,
            reason: true,
            createdAt: true,
            actor: PERSON,
            subject: PERSON,
            administrator: ADMINISTRATOR,
          },
          orderBy: { createdAt: 'desc' },
          take: GROUP_RULES.adminHistoryLimit,
        },
      },
    });
    if (!group) throw groupNotFound();
    const [catalogue, cases, groupReports, openGroupReports] = await Promise.all([
      this.catalogue.snapshot(),
      this.prisma.moderationCase.findMany({
        where: aboutGroup([groupId]),
        select: {
          id: true,
          number: true,
          status: true,
          reason: true,
          severity: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.groupReport.findMany({
        where: { groupId },
        select: {
          id: true,
          reason: true,
          details: true,
          status: true,
          createdAt: true,
          reporter: PERSON,
          resolvedAt: true,
          resolvedBy: ADMINISTRATOR,
          resolutionNote: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: GROUP_RULES.adminHistoryLimit,
      }),
      this.prisma.groupReport.count({ where: { groupId, status: GroupReportStatus.OPEN } }),
    ]);
    const owner = group.members.filter((member) => member.role === GroupMemberRole.OWNER);
    const openReportCount =
      cases.filter((c) => OPEN_CASES.includes(c.status)).length + openGroupReports;
    return {
      ...groupRow({ ...group, members: owner }, catalogue, openReportCount, this.photoUrl),
      description: group.description,
      members: adminMembers(group.members, this.photoUrl),
      pendingInvitationsCount: group._count.invitations,
      updatedAt: group.updatedAt.toISOString(),
      suspension: group.suspendedAt
        ? { at: group.suspendedAt.toISOString(), reason: group.suspensionReason }
        : null,
      deletedAt: group.deletedAt?.toISOString() ?? null,
      history: group.events.map((event) => adminEvent(event, this.photoUrl)),
      reports: cases.map(adminReport),
      groupReports: groupReports.map((report) => adminGroupReport(report, this.photoUrl)),
    };
  }

  /**
   * Closes a candidate's report about the group with a note on what was done (also for a
   * deleted group). The reporter isn't told and the group never learns of it.
   */
  async resolveReport(
    admin: Admin,
    groupId: string,
    reportId: string,
    note: string,
    context: RequestContext,
  ): Promise<AdminGroupDetail> {
    const group = await this.find(groupId);
    const report = isUuid(reportId)
      ? await this.prisma.groupReport.findFirst({
          where: { id: reportId, groupId },
          select: { status: true },
        })
      : null;
    if (!report) throw reportNotFound();
    if (report.status !== GroupReportStatus.OPEN) throw alreadyResolved();
    const { count } = await this.prisma.groupReport.updateMany({
      where: { id: reportId, groupId, status: GroupReportStatus.OPEN },
      data: {
        status: GroupReportStatus.RESOLVED,
        resolvedById: admin.id,
        resolvedAt: new Date(),
        resolutionNote: note,
      },
    });
    if (count === 0) throw alreadyResolved();
    await this.audit.record({
      action: ADMIN_GROUPS_AUDIT.reportResolved,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { groupId: group.id, name: group.name, reportId, note },
    });
    await this.events.groupReportsChanged();
    return this.detail(groupId);
  }

  /** Read-only for its members until restored; Discover hides it. Members are told. */
  async suspend(admin: Admin, groupId: string, reason: string, context: RequestContext) {
    const group = await this.find(groupId);
    if (group.status !== StudyGroupStatus.ACTIVE) {
      throw invalidState('Only an active group can be suspended.');
    }
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.studyGroup.updateMany({
        where: { id: groupId, status: StudyGroupStatus.ACTIVE },
        data: { status: StudyGroupStatus.SUSPENDED, suspendedAt: now, suspensionReason: reason },
      });
      if (count === 0) throw invalidState('Only an active group can be suspended.');
      await this.event(tx, admin, groupId, StudyGroupEventKind.SUSPENDED, reason);
    });
    await this.record(admin, ADMIN_GROUPS_AUDIT.suspended, group, reason, context);
    await this.events.groupStatusChanged(groupId, 'group.suspended');
    return this.detail(groupId);
  }

  async restore(admin: Admin, groupId: string, reason: string, context: RequestContext) {
    const group = await this.find(groupId);
    if (group.status !== StudyGroupStatus.SUSPENDED) {
      throw invalidState('Only a suspended group can be restored.');
    }
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.studyGroup.updateMany({
        where: { id: groupId, status: StudyGroupStatus.SUSPENDED },
        data: { status: StudyGroupStatus.ACTIVE, suspendedAt: null, suspensionReason: null },
      });
      if (count === 0) throw invalidState('Only a suspended group can be restored.');
      await this.event(tx, admin, groupId, StudyGroupEventKind.RESTORED, reason);
    });
    await this.record(admin, ADMIN_GROUPS_AUDIT.restored, group, reason, context);
    await this.events.groupStatusChanged(groupId, 'group.restored');
    return this.detail(groupId);
  }

  /** The group and its chat disappear for every member; messages stay for Moderation. */
  async remove(admin: Admin, groupId: string, reason: string, context: RequestContext) {
    const group = await this.findLive(groupId);
    const members = await this.memberIds(groupId);
    await this.prisma.$transaction(async (tx) => {
      await lockGroupIn(tx, groupId);
      if (!(await deleteGroupIn(tx, groupId, new Date()))) {
        throw invalidState('This group was deleted.');
      }
      await this.event(tx, admin, groupId, StudyGroupEventKind.DELETED, reason);
    });
    await this.record(admin, ADMIN_GROUPS_AUDIT.deleted, group, reason, context);
    this.events.groupChanged(members, group.conversationId);
    await this.notices.groupDeleted(groupId, members, null);
    return this.detail(groupId);
  }

  /** Anyone but the owner (change the owner first). They leave the group chat. */
  async removeMember(
    admin: Admin,
    groupId: string,
    userId: string,
    reason: string,
    context: RequestContext,
  ) {
    const group = await this.findLive(groupId);
    await this.roleOf(groupId, userId);
    const members = await this.memberIds(groupId);
    await this.prisma.$transaction(async (tx) => {
      await this.lockLive(tx, groupId);
      const role = await roleIn(tx, groupId, userId);
      if (!role) throw memberNotFound();
      if (role === GroupMemberRole.OWNER) {
        throw invalidState('Change the group admin before removing them.');
      }
      await removeMemberIn(tx, groupId, userId);
      await recordRemovalIn(tx, groupId, userId, { administratorId: admin.id });
      await this.event(tx, admin, groupId, StudyGroupEventKind.MEMBER_REMOVED, reason, userId);
    });
    await this.record(admin, ADMIN_GROUPS_AUDIT.memberRemoved, group, reason, context, {
      userId,
    });
    this.events.groupChanged(members, group.conversationId);
    await this.notices.groupMemberChanged({ key: 'group.removed', groupId, userId, actorId: null });
    return this.detail(groupId);
  }

  /** Another member becomes the owner; the previous owner becomes a moderator. */
  async transfer(
    admin: Admin,
    groupId: string,
    userId: string,
    reason: string,
    context: RequestContext,
  ) {
    const group = await this.findLive(groupId);
    await this.roleOf(groupId, userId);
    const owner = await this.prisma.$transaction(async (tx) => {
      await this.lockLive(tx, groupId);
      const role = await roleIn(tx, groupId, userId);
      if (!role) throw memberNotFound();
      if (role === GroupMemberRole.OWNER) {
        throw invalidState('This person is already the group admin.');
      }
      const owner = await tx.groupMember.findFirst({
        where: { groupId, role: GroupMemberRole.OWNER },
        select: { userId: true },
      });
      if (owner) {
        await transferOwnershipIn(tx, groupId, owner.userId, userId);
      } else {
        await tx.groupMember.update({
          where: { groupId_userId: { groupId, userId } },
          data: { role: GroupMemberRole.OWNER },
        });
      }
      await this.event(
        tx,
        admin,
        groupId,
        StudyGroupEventKind.OWNERSHIP_TRANSFERRED,
        reason,
        userId,
      );
      return owner;
    });
    await this.record(admin, ADMIN_GROUPS_AUDIT.ownershipTransferred, group, reason, context, {
      fromUserId: owner?.userId ?? null,
      toUserId: userId,
    });
    this.events.groupChanged(await this.memberIds(groupId), group.conversationId);
    await this.notices.groupMemberChanged({
      key: 'group.made-owner',
      groupId,
      userId,
      actorId: null,
    });
    return this.detail(groupId);
  }

  private async find(groupId: string) {
    const group = isUuid(groupId)
      ? await this.prisma.studyGroup.findUnique({
          where: { id: groupId },
          select: { id: true, name: true, status: true, conversation: { select: { id: true } } },
        })
      : null;
    if (!group) throw groupNotFound();
    return { ...group, conversationId: group.conversation?.id ?? null };
  }

  private async findLive(groupId: string) {
    const group = await this.find(groupId);
    if (group.status === StudyGroupStatus.DELETED) {
      throw invalidState('This group was deleted.');
    }
    return group;
  }

  /** Locks the group for this change; it must not be deleted. */
  private async lockLive(tx: Prisma.TransactionClient, groupId: string): Promise<void> {
    const locked = await lockGroupIn(tx, groupId);
    if (!locked) throw groupNotFound();
    if (locked.status === StudyGroupStatus.DELETED) throw invalidState('This group was deleted.');
  }

  private async roleOf(groupId: string, userId: string): Promise<GroupMemberRole> {
    const member = isUuid(userId)
      ? await this.prisma.groupMember.findUnique({
          where: { groupId_userId: { groupId, userId } },
          select: { role: true },
        })
      : null;
    if (!member) throw memberNotFound();
    return member.role;
  }

  private async memberIds(groupId: string): Promise<string[]> {
    const rows = await this.prisma.groupMember.findMany({
      where: { groupId },
      select: { userId: true },
    });
    return rows.map((row) => row.userId);
  }

  private event(
    tx: Prisma.TransactionClient,
    admin: Admin,
    groupId: string,
    kind: StudyGroupEventKind,
    reason: string,
    subjectId: string | null = null,
  ) {
    return tx.studyGroupEvent.create({
      data: { groupId, kind, administratorId: admin.id, subjectId, reason },
    });
  }

  private record(
    admin: Admin,
    action: string,
    group: { readonly id: string; readonly name: string },
    reason: string,
    context: RequestContext,
    extra: Record<string, string | null> = {},
  ): Promise<void> {
    return this.audit.record({
      action,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { groupId: group.id, name: group.name, reason, ...extra },
    });
  }

  /**
   * Per group: distinct open Moderation cases from reports on messages in its chat, plus open
   * reports about the group itself.
   */
  private async openReportCounts(groupIds: readonly string[]): Promise<Map<string, number>> {
    if (groupIds.length === 0) return new Map();
    const [cases, groupReports] = await Promise.all([
      this.openCases(groupIds),
      this.prisma.groupReport.groupBy({
        by: ['groupId'],
        where: { groupId: { in: [...groupIds] }, status: GroupReportStatus.OPEN },
        _count: { _all: true },
      }),
    ]);
    const counts = new Map(cases);
    for (const row of groupReports) {
      counts.set(row.groupId, (counts.get(row.groupId) ?? 0) + row._count._all);
    }
    return counts;
  }

  /** Distinct open Moderation cases per group, from reports on messages in its chat. */
  private async openCases(groupIds: readonly string[]): Promise<Map<string, number>> {
    const cases = await this.prisma.moderationCase.findMany({
      where: { status: { in: OPEN_CASES }, ...aboutGroup(groupIds) },
      select: {
        id: true,
        reports: {
          select: {
            messages: {
              select: { message: { select: { conversation: { select: { groupId: true } } } } },
            },
          },
        },
      },
    });
    const counts = new Map<string, number>();
    for (const found of cases) {
      const groups = new Set(
        found.reports.flatMap((report) =>
          report.messages.flatMap((m) =>
            m.message.conversation.groupId ? [m.message.conversation.groupId] : [],
          ),
        ),
      );
      for (const groupId of groups) counts.set(groupId, (counts.get(groupId) ?? 0) + 1);
    }
    return counts;
  }

  /** Group name, or the owner's name, email or usr_ reference. */
  private async searchWhere(search: string): Promise<Prisma.StudyGroupWhereInput> {
    const digits = referenceDigits(search);
    let owner: Prisma.UserWhereInput;
    if (digits) {
      const rows = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id::text AS id FROM users WHERE replace(id::text, '-', '') LIKE ${`%${digits}`}`;
      owner = { id: { in: rows.map((row) => row.id) } };
    } else if (search.includes('@')) {
      owner = { email: search };
    } else {
      const words = search.split(/\s+/).filter(Boolean);
      owner = {
        AND: words.map((word) => ({
          OR: [
            { firstName: { contains: word, mode: 'insensitive' as const } },
            { lastName: { contains: word, mode: 'insensitive' as const } },
          ],
        })),
      };
    }
    return {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { members: { some: { role: GroupMemberRole.OWNER, user: owner } } },
      ],
    };
  }
}

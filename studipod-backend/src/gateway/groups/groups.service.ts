import { Injectable } from '@nestjs/common';
import { BillingEntitlements } from '../../modules/subscriptions/billing-entitlements.service';
import { PrismaService } from '../../database/prisma.service';
import {
  GroupInvitationStatus,
  GroupMemberRole,
  StudyGroupEventKind,
  StudyGroupStatus,
  StudyGroupVisibility,
  type Prisma,
} from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import {
  addMemberIn,
  deleteGroupIn,
  isDuplicateMember,
  lockGroupIn,
  lockPersonIn,
  membershipsIn,
  removeMemberIn,
  roleIn,
} from '../../modules/groups/group-lifecycle';
import {
  cantCreateReason,
  cleanDescription,
  discoverWindow,
  spotsLeft,
  VISIBILITY_FROM_API,
  type ListSlice,
} from '../../modules/groups/group-rules';
import { GROUP_RULES } from '../../modules/groups/groups.constants';
import { EventNotifications } from '../../modules/notifications/event-notifications.service';
import { NotificationEvents } from '../../modules/notifications/notification-events.service';
import { myExamChoices } from '../exams/my-exams-answers';
import type { OnboardingAnswers } from '../onboarding/onboarding.types';
import type { CreateGroupDto, DiscoverGroupsQueryDto, UpdateGroupDto } from './dto/groups.dto';
import {
  blockedIdsOf,
  loadGroup,
  recordEvent,
  requireAbility,
  requireActive,
  requireEligible,
  requireMember,
  standingOf,
} from './group-access';
import {
  detailAbilities,
  GROUP_SELECT,
  memberViews,
  PERSON_SELECT,
  personView,
  summaryView,
  type DiscoverPageView,
  type GroupDetailView,
  type MyGroupsView,
} from './group-views';
import {
  alreadyMember,
  emailNotVerified,
  groupFull,
  groupNotFound,
  groupSuspended,
  invitationClosed,
  inviteOnly,
  invalidField,
  limitReached,
  membershipLimit,
  ownerMustTransfer,
  planRequired,
  removedFromGroup,
} from './groups.errors';

/** Discover's order: biggest first, then newest, then by id so pages never overlap. */
const DISCOVER_ORDER: Prisma.StudyGroupOrderByWithRelationInput[] = [
  { members: { _count: 'desc' } },
  { createdAt: 'desc' },
  { id: 'asc' },
];

/**
 * Webapp Groups: the candidate's study groups, Discover (open groups for their exams),
 * creating (Plus plan, confirmed email), editing, deleting, joining and leaving. Each group
 * has one chat in Messages; membership of the group is membership of the chat.
 */
@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogue: CatalogueStore,
    private readonly storage: ObjectStorage,
    private readonly events: NotificationEvents,
    private readonly notices: EventNotifications,
    private readonly entitlements: BillingEntitlements,
  ) {}

  /** The groups they are in, newest activity first, and whether they can create one. */
  async mine(userId: string): Promise<MyGroupsView> {
    const [rows, standing, invitationsCount, catalogue] = await Promise.all([
      this.prisma.groupMember.findMany({
        where: { userId, group: { status: { not: StudyGroupStatus.DELETED } } },
        select: { role: true, group: { select: GROUP_SELECT } },
        orderBy: { joinedAt: 'desc' },
      }),
      standingOf(this.prisma, userId, this.entitlements),
      this.prisma.groupInvitation.count({
        where: {
          inviteeId: userId,
          status: GroupInvitationStatus.PENDING,
          group: { status: StudyGroupStatus.ACTIVE },
        },
      }),
      this.catalogue.snapshot(),
    ]);
    const reason = cantCreateReason(standing);
    return {
      items: rows.map((row) => summaryView(row.group, row.role, catalogue)),
      canCreate: reason === null,
      cantCreateReason: reason,
      ownedCount: standing.ownedGroups,
      ownedLimit: standing.groupsMax,
      invitationsCount,
    };
  }

  /**
   * Open, active groups for one exam (or every exam in My exams) that the candidate isn't
   * in, biggest first. Groups owned by someone they blocked (or who blocked them) are left out.
   * With `includeJoined`, the active groups for those exams they are in (invite-only ones
   * too) come first, biggest first, with their role.
   */
  async discover(userId: string, query: DiscoverGroupsQueryDto): Promise<DiscoverPageView> {
    const page = query.page ?? 1;
    const pageSize = GROUP_RULES.discoverPageSize;
    const examIds = query.examId ? [query.examId] : await this.myExamIds(userId);
    if (examIds.length === 0) return { items: [], total: 0, page, pageSize };
    const othersWhere = await this.discoverableWhere(userId, examIds);
    if (!query.includeJoined) {
      const [rows, total, catalogue] = await Promise.all([
        this.discoverRows(othersWhere, { skip: (page - 1) * pageSize, take: pageSize }),
        this.prisma.studyGroup.count({ where: othersWhere }),
        this.catalogue.snapshot(),
      ]);
      return { items: rows.map((row) => summaryView(row, null, catalogue)), total, page, pageSize };
    }
    const joinedWhere: Prisma.StudyGroupWhereInput = {
      status: StudyGroupStatus.ACTIVE,
      examId: { in: examIds },
      members: { some: { userId } },
    };
    const [joinedTotal, othersTotal] = await Promise.all([
      this.prisma.studyGroup.count({ where: joinedWhere }),
      this.prisma.studyGroup.count({ where: othersWhere }),
    ]);
    const slices = discoverWindow(page, pageSize, joinedTotal);
    const [joined, others, catalogue] = await Promise.all([
      this.prisma.studyGroup.findMany({
        where: joinedWhere,
        select: { ...GROUP_SELECT, members: { where: { userId }, select: { role: true } } },
        orderBy: DISCOVER_ORDER,
        ...slices.joined,
      }),
      this.discoverRows(othersWhere, slices.others),
      this.catalogue.snapshot(),
    ]);
    const items = [
      ...joined.map((row) => summaryView(row, row.members[0]?.role ?? null, catalogue)),
      ...others.map((row) => summaryView(row, null, catalogue)),
    ];
    return { items, total: joinedTotal + othersTotal, page, pageSize };
  }

  /**
   * One group. Members see it whole. Anyone else sees an active open group, or one they hold
   * a pending invitation to, as a summary with the owner and member count only (no member
   * list). Someone blocked either way with the owner gets a 404.
   */
  async detail(userId: string, groupId: string): Promise<GroupDetailView> {
    const [group, myInvitation] = await Promise.all([
      this.prisma.studyGroup.findFirst({
        where: { id: groupId, status: { not: StudyGroupStatus.DELETED } },
        select: {
          ...GROUP_SELECT,
          members: {
            select: { role: true, joinedAt: true, user: { select: PERSON_SELECT } },
          },
        },
      }),
      this.prisma.groupInvitation.findFirst({
        where: { groupId, inviteeId: userId, status: GroupInvitationStatus.PENDING },
        select: { id: true },
      }),
    ]);
    if (!group) throw groupNotFound();
    const me = group.members.find((member) => member.user.id === userId);
    const isPublic =
      group.status === StudyGroupStatus.ACTIVE && group.visibility === StudyGroupVisibility.OPEN;
    if (!me && !isPublic && !myInvitation) throw groupNotFound();
    if (!me && (await this.ownerBlocksEitherWay(userId, groupId))) throw groupNotFound();
    const [catalogue, joinable] = await Promise.all([
      this.catalogue.snapshot(),
      me ? Promise.resolve(false) : this.canJoinMore(userId, groupId, myInvitation !== null),
    ]);
    const summary = summaryView(group, me?.role ?? null, catalogue);
    const owner = group.members.find((member) => member.role === GroupMemberRole.OWNER);
    const can = detailAbilities(summary.myRole, group, summary.isFull, joinable);
    return {
      ...summary,
      owner: owner ? personView(owner.user, this.storage) : null,
      members: me ? memberViews(group.members, userId, this.storage) : [],
      myInvitationId: myInvitation?.id ?? null,
      pendingInvitations: can.invite ? await this.pendingInvitations(groupId) : [],
      can,
    };
  }

  /**
   * A plan that allows groups and a confirmed email; at most the plan's number of owned groups.
   * They become its owner.
   */
  async create(userId: string, body: CreateGroupDto): Promise<GroupDetailView> {
    const standing = await standingOf(this.prisma, userId, this.entitlements);
    const reason = cantCreateReason(standing);
    if (reason === 'emailNotVerified') throw emailNotVerified();
    if (reason === 'planRequired') throw planRequired();
    if (reason === 'groupLimit') throw limitReached(standing.groupsMax);
    const catalogue = await this.catalogue.snapshot();
    const examId = body.examId ?? null;
    this.checkExam(catalogue, examId, body.visibility === 'open');
    const now = new Date();
    const groupId = await this.prisma.$transaction(async (tx) => {
      // Counted again under the person's lock, so parallel requests can't pass the caps.
      await lockPersonIn(tx, userId);
      const owned = await tx.groupMember.count({
        where: {
          userId,
          role: GroupMemberRole.OWNER,
          group: { status: { not: StudyGroupStatus.DELETED } },
        },
      });
      if (owned >= standing.groupsMax) throw limitReached(standing.groupsMax);
      if ((await membershipsIn(tx, userId)) >= GROUP_RULES.maxMemberships) {
        throw membershipLimit();
      }
      const group = await tx.studyGroup.create({
        data: {
          name: body.name,
          description: cleanDescription(body.description),
          examId,
          visibility: VISIBILITY_FROM_API[body.visibility],
          memberLimit: GROUP_RULES.memberLimit,
          createdById: userId,
        },
        select: { id: true },
      });
      const conversation = await tx.conversation.create({
        data: { groupId: group.id },
        select: { id: true },
      });
      await addMemberIn(
        tx,
        { id: group.id, conversationId: conversation.id },
        userId,
        GroupMemberRole.OWNER,
        now,
      );
      await recordEvent(tx, {
        groupId: group.id,
        kind: StudyGroupEventKind.CREATED,
        actorId: userId,
      });
      return group.id;
    });
    return this.detail(userId, groupId);
  }

  /** Owner and moderators: name, about, exam and visibility. An open group needs an exam. */
  async update(userId: string, groupId: string, body: UpdateGroupDto): Promise<GroupDetailView> {
    const group = await loadGroup(this.prisma, userId, groupId);
    const role = requireMember(group);
    requireActive(group);
    requireAbility(role === 'owner' || role === 'moderator');
    const visibility = body.visibility ? VISIBILITY_FROM_API[body.visibility] : group.visibility;
    const examId = body.examId === undefined ? group.examId : body.examId;
    if (body.examId !== undefined || body.visibility !== undefined) {
      this.checkExam(
        await this.catalogue.snapshot(),
        examId,
        visibility === StudyGroupVisibility.OPEN,
        body.examId !== undefined && body.examId !== group.examId,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.studyGroup.update({
        where: { id: groupId },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.description !== undefined
            ? { description: cleanDescription(body.description) }
            : {}),
          examId,
          visibility,
        },
      });
      await recordEvent(tx, { groupId, kind: StudyGroupEventKind.UPDATED, actorId: userId });
    });
    await this.tellMembers(group);
    return this.detail(userId, groupId);
  }

  /** Owner only (even while suspended). The group and its chat are gone for everyone. */
  async remove(userId: string, groupId: string): Promise<void> {
    const group = await loadGroup(this.prisma, userId, groupId);
    requireAbility(requireMember(group) === 'owner', 'Only the admin can delete this group.');
    const members = await this.memberIds(groupId);
    const deleted = await this.prisma.$transaction(async (tx) => {
      await lockGroupIn(tx, groupId);
      if ((await roleIn(tx, groupId, userId)) !== GroupMemberRole.OWNER) {
        requireAbility(false, 'Only the admin can delete this group.');
      }
      if (!(await deleteGroupIn(tx, groupId, new Date()))) return false;
      await recordEvent(tx, { groupId, kind: StudyGroupEventKind.DELETED, actorId: userId });
      return true;
    });
    this.events.groupChanged(members, group.conversationId);
    if (deleted) await this.notices.groupDeleted(groupId, members, userId);
  }

  /**
   * Open, active groups with room. A pending invitation lets them join an invite-only one.
   * Someone a lead or StudiPod removed needs a new invitation.
   */
  async join(userId: string, groupId: string): Promise<GroupDetailView> {
    const group = await loadGroup(this.prisma, userId, groupId);
    if (group.role) throw alreadyMember();
    requireActive(group);
    await this.admit(userId, groupId, null);
    return this.detail(userId, groupId);
  }

  /**
   * Leave the group and its chat. The owner hands it on first when anyone else is left; the
   * last member leaving deletes it. Decided under the group's lock, so two last members
   * leaving at once can't leave an empty active group.
   */
  async leave(userId: string, groupId: string): Promise<void> {
    const group = await loadGroup(this.prisma, userId, groupId);
    requireMember(group);
    const members = await this.memberIds(groupId);
    await this.prisma.$transaction(async (tx) => {
      const locked = await lockGroupIn(tx, groupId);
      const role = await roleIn(tx, groupId, userId);
      if (!locked || !role) throw groupNotFound();
      if (role === GroupMemberRole.OWNER && locked.memberCount > 1) throw ownerMustTransfer();
      const now = new Date();
      await removeMemberIn(tx, groupId, userId, now);
      if (locked.memberCount <= 1) {
        await deleteGroupIn(tx, groupId, now);
        await recordEvent(tx, { groupId, kind: StudyGroupEventKind.DELETED, actorId: userId });
      }
    });
    this.events.groupChanged(members, group.conversationId);
  }

  /**
   * Adds the candidate, joining (`invitationId` null: any pending invitation of theirs is
   * used) or accepting one invitation. Everything is checked again under the person's and
   * the group's locks: status, membership, invitation, removal, their membership cap and the
   * member limit (a held invitation already counts toward it).
   */
  async admit(userId: string, groupId: string, invitationId: string | null): Promise<void> {
    await requireEligible(this.prisma, userId);
    if (await this.ownerBlocksEitherWay(userId, groupId)) throw groupNotFound();
    let conversationId: string | null;
    try {
      conversationId = await this.prisma.$transaction(async (tx) => {
        await lockPersonIn(tx, userId);
        const group = await lockGroupIn(tx, groupId);
        if (!group?.conversationId || group.status === StudyGroupStatus.DELETED) {
          throw groupNotFound();
        }
        if (group.status !== StudyGroupStatus.ACTIVE) throw groupSuspended();
        if (await roleIn(tx, groupId, userId)) throw alreadyMember();
        const invitation = await tx.groupInvitation.findFirst({
          where: {
            groupId,
            inviteeId: userId,
            status: GroupInvitationStatus.PENDING,
            ...(invitationId ? { id: invitationId } : {}),
          },
          select: { inviterId: true },
        });
        if (invitationId && !invitation) throw invitationClosed();
        const removal = await tx.groupRemoval.findUnique({
          where: { groupId_userId: { groupId, userId } },
          select: { userId: true },
        });
        if (!invitation && group.visibility !== StudyGroupVisibility.OPEN) throw inviteOnly();
        if (removal && !(await this.fromCurrentLead(tx, groupId, invitation?.inviterId))) {
          throw removedFromGroup();
        }
        if ((await membershipsIn(tx, userId)) >= GROUP_RULES.maxMemberships) {
          throw membershipLimit();
        }
        const left = spotsLeft({
          memberLimit: group.memberLimit,
          memberCount: group.memberCount,
          pendingInvitations: group.pendingInvitations - (invitation ? 1 : 0),
        });
        if (left === 0) throw groupFull(group.memberLimit, 0);
        const chat = { id: groupId, conversationId: group.conversationId };
        await addMemberIn(tx, chat, userId, GroupMemberRole.MEMBER, new Date());
        if (removal) {
          await tx.groupRemoval.delete({ where: { groupId_userId: { groupId, userId } } });
        }
        return group.conversationId;
      });
    } catch (error: unknown) {
      if (isDuplicateMember(error)) throw alreadyMember();
      throw error;
    }
    this.events.groupChanged(await this.memberIds(groupId), conversationId);
    await this.notices.groupMemberJoined(groupId, userId);
  }

  /** Everyone in the group's chat reloads it (name, members or roles changed). */
  async tellMembers(group: { readonly id: string; readonly conversationId: string }) {
    this.events.groupChanged(await this.memberIds(group.id), group.conversationId);
  }

  async memberIds(groupId: string): Promise<string[]> {
    const rows = await this.prisma.groupMember.findMany({
      where: { groupId },
      select: { userId: true },
    });
    return rows.map((row) => row.userId);
  }

  private async pendingInvitations(
    groupId: string,
  ): Promise<GroupDetailView['pendingInvitations']> {
    const rows = await this.prisma.groupInvitation.findMany({
      where: { groupId, status: GroupInvitationStatus.PENDING },
      select: {
        id: true,
        createdAt: true,
        invitee: { select: PERSON_SELECT },
        inviter: { select: PERSON_SELECT },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({
      id: row.id,
      invitee: personView(row.invitee, this.storage),
      invitedBy: row.inviter ? personView(row.inviter, this.storage) : null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  /** Whether an invitation came from someone who is the owner or a moderator now. */
  private async fromCurrentLead(
    tx: Prisma.TransactionClient,
    groupId: string,
    inviterId: string | null | undefined,
  ): Promise<boolean> {
    if (!inviterId) return false;
    const role = await roleIn(tx, groupId, inviterId);
    return role === GroupMemberRole.OWNER || role === GroupMemberRole.MODERATOR;
  }

  /**
   * Whether a non-member could join now: under their membership cap, and holding an
   * invitation or (for open groups) not removed from it.
   */
  private async canJoinMore(
    userId: string,
    groupId: string,
    hasInvitation: boolean,
  ): Promise<boolean> {
    const [memberships, removal] = await Promise.all([
      this.prisma.groupMember.count({
        where: { userId, group: { status: { not: StudyGroupStatus.DELETED } } },
      }),
      this.prisma.groupRemoval.findUnique({
        where: { groupId_userId: { groupId, userId } },
        select: { userId: true },
      }),
    ]);
    return memberships < GROUP_RULES.maxMemberships && (hasInvitation || removal === null);
  }

  /** Whether this person and the group's owner blocked each other, either way. */
  async ownerBlocksEitherWay(userId: string, groupId: string): Promise<boolean> {
    const blocked = await blockedIdsOf(this.prisma, userId);
    if (blocked.length === 0) return false;
    const owner = await this.prisma.groupMember.findFirst({
      where: { groupId, role: GroupMemberRole.OWNER, userId: { in: blocked } },
      select: { userId: true },
    });
    return owner !== null;
  }

  /**
   * The exam must be in the directory (a newly chosen one must be live); an open group needs
   * one, because Discover lists open groups by exam.
   */
  private checkExam(
    catalogue: CatalogueSnapshot,
    examId: string | null,
    isOpen: boolean,
    isNewChoice = true,
  ): void {
    if (examId === null) {
      if (isOpen) {
        throw invalidField('examId', 'required', 'Choose the exam this open group prepares for.');
      }
      return;
    }
    const exam = catalogue.exam(examId);
    if (!exam || (isNewChoice && !exam.live)) {
      throw invalidField('examId', 'unknown', 'Choose an exam from the list.');
    }
  }

  /**
   * The groups Search may show this person: the ones they are in (not deleted) and the ones
   * Discover would list them (open, active, for one of their exams, no block with the owner).
   */
  async searchableWhere(userId: string): Promise<Prisma.StudyGroupWhereInput> {
    const mine: Prisma.StudyGroupWhereInput = {
      status: { not: StudyGroupStatus.DELETED },
      members: { some: { userId } },
    };
    const examIds = await this.myExamIds(userId);
    if (examIds.length === 0) return mine;
    return { OR: [mine, await this.discoverableWhere(userId, examIds)] };
  }

  /** Open, active groups for these exams that they aren't in, no block either way with the owner. */
  private async discoverableWhere(
    userId: string,
    examIds: readonly string[],
  ): Promise<Prisma.StudyGroupWhereInput> {
    const blocked = await blockedIdsOf(this.prisma, userId);
    return {
      status: StudyGroupStatus.ACTIVE,
      visibility: StudyGroupVisibility.OPEN,
      examId: { in: [...examIds] },
      members: { none: { userId } },
      ...(blocked.length > 0
        ? {
            NOT: {
              members: { some: { role: GroupMemberRole.OWNER, userId: { in: blocked } } },
            },
          }
        : {}),
    };
  }

  /** One slice of a Discover list, biggest first (none asked for: no query). */
  private discoverRows(where: Prisma.StudyGroupWhereInput, slice: ListSlice) {
    if (slice.take === 0) return Promise.resolve([]);
    return this.prisma.studyGroup.findMany({
      where,
      select: GROUP_SELECT,
      orderBy: DISCOVER_ORDER,
      ...slice,
    });
  }

  private async myExamIds(userId: string): Promise<string[]> {
    const onboarding = await this.prisma.candidateOnboarding.findUnique({
      where: { userId },
      select: { answers: true },
    });
    if (!onboarding) return [];
    return myExamChoices(onboarding.answers as OnboardingAnswers).map((choice) => choice.examId);
  }
}

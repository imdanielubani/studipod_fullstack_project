import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  GroupInvitationStatus,
  GroupMemberRole,
  StudyGroupEventKind,
  StudyGroupStatus,
  UserStatus,
  type Prisma,
} from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import {
  cancelInvitationsFromIn,
  lockGroupIn,
  recordRemovalIn,
  removeMemberIn,
  roleIn,
  transferOwnershipIn,
} from '../../modules/groups/group-lifecycle';
import {
  canChangeRole,
  canRemove,
  ROLE_FROM_API,
  ROLE_TO_API,
  spotsLeft,
} from '../../modules/groups/group-rules';
import type { InviteSkipReason } from '../../modules/groups/groups.constants';
import { EventNotifications } from '../../modules/notifications/event-notifications.service';
import { NotificationEvents } from '../../modules/notifications/notification-events.service';
import type { ChangeRoleDto, InviteToGroupDto, TransferGroupDto } from './dto/groups.dto';
import {
  blockedIdsOf,
  loadGroup,
  recordEvent,
  requireAbility,
  requireActive,
  requireMember,
} from './group-access';
import {
  GROUP_SELECT,
  PERSON_SELECT,
  personView,
  summaryView,
  type GroupDetailView,
  type InvitationView,
  type InviteResultView,
} from './group-views';
import {
  groupFull,
  groupNotFound,
  groupSuspended,
  invitationClosed,
  invitationNotFound,
  memberNotFound,
  notAllowed,
} from './groups.errors';
import { GroupsService } from './groups.service';

const isLead = (role: GroupMemberRole | null): boolean =>
  role === GroupMemberRole.OWNER || role === GroupMemberRole.MODERATOR;

/**
 * Who is in a study group: invitations (sent by the owner and moderators to their partners,
 * answered by the invitee), removing members, roles and handing the group on.
 */
@Injectable()
export class GroupMembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogue: CatalogueStore,
    private readonly storage: ObjectStorage,
    private readonly events: NotificationEvents,
    private readonly groups: GroupsService,
    private readonly notices: EventNotifications,
  ) {}

  /** Invitations waiting for the candidate's answer (active groups only), newest first. */
  async invitations(userId: string): Promise<InvitationView[]> {
    const [rows, catalogue] = await Promise.all([
      this.prisma.groupInvitation.findMany({
        where: {
          inviteeId: userId,
          status: GroupInvitationStatus.PENDING,
          group: { status: StudyGroupStatus.ACTIVE },
        },
        select: {
          id: true,
          createdAt: true,
          group: { select: GROUP_SELECT },
          inviter: { select: PERSON_SELECT },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.catalogue.snapshot(),
    ]);
    return rows.map((row) => ({
      id: row.id,
      group: summaryView(row.group, null, catalogue),
      invitedBy: row.inviter ? personView(row.inviter, this.storage) : null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  /**
   * The owner and moderators invite their partners. People already in or invited, who aren't
   * a partner, or who can't be reached (a block either way, an inactive or unconfirmed
   * account) are skipped with the reason. Everyone invited must fit in the member limit,
   * checked under the group's lock.
   */
  async invite(userId: string, groupId: string, body: InviteToGroupDto): Promise<InviteResultView> {
    const group = await loadGroup(this.prisma, userId, groupId);
    const role = requireMember(group);
    requireActive(group);
    requireAbility(role === 'owner' || role === 'moderator');
    const ids = [...new Set(body.userIds)].filter((id) => id !== userId);
    const { invited, skipped } = await this.prisma.$transaction(async (tx) => {
      const locked = await lockGroupIn(tx, groupId);
      if (!locked) throw groupNotFound();
      if (locked.status !== StudyGroupStatus.ACTIVE) throw groupSuspended();
      requireAbility(isLead(await roleIn(tx, groupId, userId)));
      const reasons = await this.skipReasons(tx, userId, groupId, ids);
      const toInvite = ids.filter((id) => !reasons.has(id));
      const left = spotsLeft({
        memberLimit: locked.memberLimit,
        memberCount: locked.memberCount,
        pendingInvitations: locked.pendingInvitations,
      });
      if (toInvite.length > left) throw groupFull(locked.memberLimit, left);
      const created = await Promise.all(
        toInvite.map((inviteeId) =>
          tx.groupInvitation.create({
            data: { groupId, inviteeId, inviterId: userId },
            select: { id: true, inviteeId: true },
          }),
        ),
      );
      return { invited: created, skipped: reasons };
    });
    await Promise.all(
      invited.map((invitation) =>
        this.events.groupInvited({
          inviteeId: invitation.inviteeId,
          inviterId: userId,
          groupId,
          invitationId: invitation.id,
        }),
      ),
    );
    return {
      invited: invited.map((row) => ({ invitationId: row.id, userId: row.inviteeId })),
      skipped: [...skipped].map(([skippedId, reason]) => ({ userId: skippedId, reason })),
    };
  }

  /**
   * The invitee joins the group: a confirmed email, room, their membership cap, and no block
   * either way with the owner (checked again now). Plus isn't needed.
   */
  async accept(userId: string, invitationId: string): Promise<GroupDetailView> {
    const invitation = await this.myInvitation(userId, invitationId);
    const group = await loadGroup(this.prisma, userId, invitation.groupId);
    if (group.status !== StudyGroupStatus.ACTIVE) throw groupSuspended();
    if (group.role) {
      // Already in (they joined some other way): the invitation is simply answered.
      await this.answer(invitationId, GroupInvitationStatus.ACCEPTED);
    } else {
      await this.groups.admit(userId, group.id, invitationId);
    }
    return this.groups.detail(userId, group.id);
  }

  async decline(userId: string, invitationId: string): Promise<void> {
    await this.myInvitation(userId, invitationId);
    await this.answer(invitationId, GroupInvitationStatus.DECLINED);
  }

  /** The owner or a moderator withdraws a pending invitation. */
  async cancel(userId: string, groupId: string, invitationId: string): Promise<void> {
    const group = await loadGroup(this.prisma, userId, groupId);
    const role = requireMember(group);
    requireAbility(role === 'owner' || role === 'moderator');
    const invitation = await this.prisma.groupInvitation.findFirst({
      where: { id: invitationId, groupId },
      select: { status: true },
    });
    if (!invitation) throw invitationNotFound();
    if (invitation.status !== GroupInvitationStatus.PENDING) throw invitationClosed();
    await this.answer(invitationId, GroupInvitationStatus.CANCELLED);
  }

  /**
   * The owner removes anyone else; moderators remove plain members. Roles are read again
   * under the group's lock. The person can't join again from Discover without a new invitation.
   */
  async removeMember(userId: string, groupId: string, memberId: string): Promise<void> {
    const group = await loadGroup(this.prisma, userId, groupId);
    requireMember(group);
    requireActive(group);
    if (memberId === userId) throw notAllowed('Leave the group instead.');
    const members = await this.groups.memberIds(groupId);
    await this.prisma.$transaction(async (tx) => {
      await this.lockActive(tx, groupId);
      const [actor, target] = await Promise.all([
        roleIn(tx, groupId, userId),
        roleIn(tx, groupId, memberId),
      ]);
      if (!actor) throw groupNotFound();
      if (!target) throw memberNotFound();
      requireAbility(canRemove(ROLE_TO_API[actor], ROLE_TO_API[target]));
      await removeMemberIn(tx, groupId, memberId);
      await recordRemovalIn(tx, groupId, memberId, { removedById: userId });
      await recordEvent(tx, {
        groupId,
        kind: StudyGroupEventKind.MEMBER_REMOVED,
        actorId: userId,
        subjectId: memberId,
      });
    });
    this.events.groupChanged(members, group.conversationId);
    await this.notices.groupMemberChanged({
      key: 'group.removed',
      groupId,
      userId: memberId,
      actorId: userId,
    });
  }

  /**
   * The owner makes a member a moderator, or a moderator a member again (their pending
   * invitations are withdrawn). The owner's own role never changes this way.
   */
  async changeRole(
    userId: string,
    groupId: string,
    memberId: string,
    body: ChangeRoleDto,
  ): Promise<GroupDetailView> {
    const group = await loadGroup(this.prisma, userId, groupId);
    requireMember(group);
    requireActive(group);
    const before = await this.prisma.$transaction(async (tx) => {
      await this.lockActive(tx, groupId);
      const [actor, target] = await Promise.all([
        roleIn(tx, groupId, userId),
        roleIn(tx, groupId, memberId),
      ]);
      if (!actor) throw groupNotFound();
      if (!target) throw memberNotFound();
      requireAbility(canChangeRole(ROLE_TO_API[actor], ROLE_TO_API[target]));
      const { count } = await tx.groupMember.updateMany({
        where: { groupId, userId: memberId, role: { not: GroupMemberRole.OWNER } },
        data: { role: ROLE_FROM_API[body.role] },
      });
      if (count === 0) throw notAllowed();
      if (body.role === 'member') await cancelInvitationsFromIn(tx, groupId, memberId, new Date());
      return ROLE_TO_API[target];
    });
    await this.groups.tellMembers(group);
    if (before !== body.role) {
      await this.notices.groupMemberChanged({
        key: body.role === 'moderator' ? 'group.made-moderator' : 'group.no-longer-moderator',
        groupId,
        userId: memberId,
        actorId: userId,
      });
    }
    return this.groups.detail(userId, groupId);
  }

  /** The owner hands the group to another member and becomes a moderator. */
  async transfer(
    userId: string,
    groupId: string,
    body: TransferGroupDto,
  ): Promise<GroupDetailView> {
    const group = await loadGroup(this.prisma, userId, groupId);
    requireMember(group);
    requireActive(group);
    if (body.userId === userId) throw notAllowed('You’re already this group’s admin.');
    await this.prisma.$transaction(async (tx) => {
      await this.lockActive(tx, groupId);
      const [actor, target] = await Promise.all([
        roleIn(tx, groupId, userId),
        roleIn(tx, groupId, body.userId),
      ]);
      if (!actor) throw groupNotFound();
      requireAbility(actor === GroupMemberRole.OWNER, 'Only the admin can hand the group on.');
      if (!target) throw memberNotFound();
      await transferOwnershipIn(tx, groupId, userId, body.userId);
      await recordEvent(tx, {
        groupId,
        kind: StudyGroupEventKind.OWNERSHIP_TRANSFERRED,
        actorId: userId,
        subjectId: body.userId,
      });
    });
    await this.groups.tellMembers(group);
    await this.notices.groupMemberChanged({
      key: 'group.made-owner',
      groupId,
      userId: body.userId,
      actorId: userId,
    });
    return this.groups.detail(userId, groupId);
  }

  /** Locks the group for this change; it must still be active. */
  private async lockActive(tx: Prisma.TransactionClient, groupId: string): Promise<void> {
    const locked = await lockGroupIn(tx, groupId);
    if (!locked || locked.status === StudyGroupStatus.DELETED) throw groupNotFound();
    if (locked.status !== StudyGroupStatus.ACTIVE) throw groupSuspended();
  }

  private async myInvitation(userId: string, invitationId: string) {
    const invitation = await this.prisma.groupInvitation.findFirst({
      where: { id: invitationId, inviteeId: userId },
      select: { groupId: true, status: true },
    });
    if (!invitation) throw invitationNotFound();
    if (invitation.status !== GroupInvitationStatus.PENDING) throw invitationClosed();
    return invitation;
  }

  private async answer(invitationId: string, status: GroupInvitationStatus): Promise<void> {
    const { count } = await this.prisma.groupInvitation.updateMany({
      where: { id: invitationId, status: GroupInvitationStatus.PENDING },
      data: { status, respondedAt: new Date() },
    });
    if (count === 0) throw invitationClosed();
  }

  /** Why each person can't be invited (people missing from the map can be). */
  private async skipReasons(
    tx: Prisma.TransactionClient,
    userId: string,
    groupId: string,
    ids: readonly string[],
  ): Promise<Map<string, InviteSkipReason>> {
    if (ids.length === 0) return new Map();
    const [members, pending, partnerships, people, blocked] = await Promise.all([
      tx.groupMember.findMany({
        where: { groupId, userId: { in: [...ids] } },
        select: { userId: true },
      }),
      tx.groupInvitation.findMany({
        where: { groupId, inviteeId: { in: [...ids] }, status: GroupInvitationStatus.PENDING },
        select: { inviteeId: true },
      }),
      tx.partnership.findMany({
        where: {
          endedAt: null,
          OR: [
            { userAId: userId, userBId: { in: [...ids] } },
            { userBId: userId, userAId: { in: [...ids] } },
          ],
        },
        select: { userAId: true, userBId: true },
      }),
      tx.user.findMany({
        where: { id: { in: [...ids] }, status: UserStatus.ACTIVE, emailVerifiedAt: { not: null } },
        select: { id: true },
      }),
      blockedIdsOf(tx, userId),
    ]);
    const isMember = new Set(members.map((row) => row.userId));
    const isInvited = new Set(pending.map((row) => row.inviteeId));
    const partners = new Set(
      partnerships.map((p) => (p.userAId === userId ? p.userBId : p.userAId)),
    );
    const reachable = new Set(people.map((row) => row.id));
    const blocks = new Set(blocked);
    const reasons = new Map<string, InviteSkipReason>();
    for (const id of ids) {
      if (isMember.has(id)) reasons.set(id, 'alreadyMember');
      else if (isInvited.has(id)) reasons.set(id, 'alreadyInvited');
      else if (blocks.has(id) || !reachable.has(id)) reasons.set(id, 'unavailable');
      else if (!partners.has(id)) reasons.set(id, 'notPartner');
    }
    return reasons;
  }
}

import {
  GroupInvitationStatus,
  GroupMemberRole,
  Prisma,
  StudyGroupStatus,
  type StudyGroupVisibility,
} from '../../database/prisma/generated/client';

// Changes to a study group's membership, run inside the caller's transaction. Used by the
// candidate routes, admin Group Management and account erasure, so the group, its members
// and its chat's conversation members always move together. Callers lock the group first
// (`lockGroupIn`) so limits and roles are checked against what is really there.

type Tx = Prisma.TransactionClient;

/** Unread chat notices of a group (new messages and mentions) go with its chat. */
const GROUP_CHAT_KEYS = ['group.message', 'group.mention'];

/** The group as it is under the lock: status, limit and live counts. */
export interface LockedGroup {
  readonly id: string;
  readonly name: string;
  readonly status: StudyGroupStatus;
  readonly visibility: StudyGroupVisibility;
  readonly memberLimit: number;
  readonly conversationId: string | null;
  readonly memberCount: number;
  readonly pendingInvitations: number;
}

/**
 * Locks the group row until the transaction ends (`SELECT … FOR UPDATE`), then reads it with
 * fresh counts. Null when there is no such group.
 */
export async function lockGroupIn(tx: Tx, groupId: string): Promise<LockedGroup | null> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id::text AS id FROM study_groups WHERE id = ${groupId}::uuid FOR UPDATE`;
  if (rows.length === 0) return null;
  const group = await tx.studyGroup.findUnique({
    where: { id: groupId },
    select: {
      id: true,
      name: true,
      status: true,
      visibility: true,
      memberLimit: true,
      conversation: { select: { id: true } },
      _count: {
        select: {
          members: true,
          invitations: { where: { status: GroupInvitationStatus.PENDING } },
        },
      },
    },
  });
  if (!group) return null;
  return {
    id: group.id,
    name: group.name,
    status: group.status,
    visibility: group.visibility,
    memberLimit: group.memberLimit,
    conversationId: group.conversation?.id ?? null,
    memberCount: group._count.members,
    pendingInvitations: group._count.invitations,
  };
}

/**
 * Serialises one person's group changes (creating, joining, accepting) until the transaction
 * ends, so their owned-group and membership caps can't be passed by parallel requests.
 */
export async function lockPersonIn(tx: Tx, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`study-groups:${userId}`}))`;
}

/** Their role in the group now (read inside the transaction), or null. */
export async function roleIn(
  tx: Tx,
  groupId: string,
  userId: string,
): Promise<GroupMemberRole | null> {
  const member = await tx.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { role: true },
  });
  return member?.role ?? null;
}

/** Groups they are in now (deleted groups don't count). */
export function membershipsIn(tx: Tx, userId: string): Promise<number> {
  return tx.groupMember.count({
    where: { userId, group: { status: { not: StudyGroupStatus.DELETED } } },
  });
}

/**
 * Adds someone to the group and its chat. Earlier messages count as read for them, so
 * joining doesn't light up the badge. A pending invitation of theirs is marked accepted.
 */
export async function addMemberIn(
  tx: Tx,
  group: { readonly id: string; readonly conversationId: string },
  userId: string,
  role: GroupMemberRole,
  now: Date,
): Promise<void> {
  await tx.groupMember.create({ data: { groupId: group.id, userId, role, joinedAt: now } });
  await tx.conversationMember.upsert({
    where: { conversationId_userId: { conversationId: group.conversationId, userId } },
    create: { conversationId: group.conversationId, userId, lastReadAt: now },
    update: { lastReadAt: now, markedUnread: false, archivedAt: null },
  });
  await tx.groupInvitation.updateMany({
    where: { groupId: group.id, inviteeId: userId, status: GroupInvitationStatus.PENDING },
    data: { status: GroupInvitationStatus.ACCEPTED, respondedAt: now },
  });
}

/** Withdraws the pending invitations someone sent for this group (they no longer lead it). */
export async function cancelInvitationsFromIn(
  tx: Tx,
  groupId: string,
  inviterId: string,
  now: Date,
): Promise<void> {
  await tx.groupInvitation.updateMany({
    where: { groupId, inviterId, status: GroupInvitationStatus.PENDING },
    data: { status: GroupInvitationStatus.CANCELLED, respondedAt: now },
  });
}

/**
 * Takes someone out of the group and its chat (their messages stay): the invitations they
 * sent are withdrawn and their unread notice for the group goes.
 */
export async function removeMemberIn(
  tx: Tx,
  groupId: string,
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const { count } = await tx.groupMember.deleteMany({ where: { groupId, userId } });
  const conversation = await tx.conversation.findUnique({
    where: { groupId },
    select: { id: true },
  });
  await tx.conversationMember.deleteMany({ where: { userId, conversation: { groupId } } });
  await cancelInvitationsFromIn(tx, groupId, userId, now);
  if (conversation) {
    await tx.notification.deleteMany({
      where: {
        userId,
        type: { in: GROUP_CHAT_KEYS },
        threadKey: conversation.id,
        readAt: null,
      },
    });
  }
  return count;
}

/** Marks that a lead or an administrator removed them: Discover won't let them back in. */
export async function recordRemovalIn(
  tx: Tx,
  groupId: string,
  userId: string,
  by: { readonly removedById?: string; readonly administratorId?: string },
): Promise<void> {
  const data = {
    removedById: by.removedById ?? null,
    administratorId: by.administratorId ?? null,
  };
  await tx.groupRemoval.upsert({
    where: { groupId_userId: { groupId, userId } },
    create: { groupId, userId, ...data },
    update: { ...data, createdAt: new Date() },
  });
}

/**
 * Hands the group from its owner to another member; the previous owner becomes a moderator.
 * The old owner steps down first so there is never a second owner; both writes are
 * conditional, and a group never ends up without an owner (the transaction fails instead).
 */
export async function transferOwnershipIn(
  tx: Tx,
  groupId: string,
  fromId: string,
  toId: string,
): Promise<void> {
  const stepped = await tx.groupMember.updateMany({
    where: { groupId, userId: fromId, role: GroupMemberRole.OWNER },
    data: { role: GroupMemberRole.MODERATOR },
  });
  const promoted = await tx.groupMember.updateMany({
    where: { groupId, userId: toId, role: { not: GroupMemberRole.OWNER } },
    data: { role: GroupMemberRole.OWNER },
  });
  if (stepped.count !== 1 || promoted.count !== 1) {
    throw new Error(`Ownership of group ${groupId} changed during the transfer`);
  }
}

/**
 * Soft delete: the group and its chat are gone for every member (their conversation rows and
 * unread group notices go) and pending invitations are withdrawn. Members, messages and
 * history stay for Moderation.
 */
export async function deleteGroupIn(tx: Tx, groupId: string, now: Date): Promise<boolean> {
  const { count } = await tx.studyGroup.updateMany({
    where: { id: groupId, status: { not: StudyGroupStatus.DELETED } },
    data: { status: StudyGroupStatus.DELETED, deletedAt: now },
  });
  if (count === 0) return false;
  await tx.groupInvitation.updateMany({
    where: { groupId, status: GroupInvitationStatus.PENDING },
    data: { status: GroupInvitationStatus.CANCELLED, respondedAt: now },
  });
  const conversation = await tx.conversation.findUnique({
    where: { groupId },
    select: { id: true },
  });
  await tx.conversationMember.deleteMany({ where: { conversation: { groupId } } });
  if (conversation) {
    await tx.notification.deleteMany({
      where: { type: { in: GROUP_CHAT_KEYS }, threadKey: conversation.id, readAt: null },
    });
  }
  return true;
}

/** A second membership row for the same person (two joins at once). */
export function isDuplicateMember(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

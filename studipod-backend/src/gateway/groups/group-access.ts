import type { PrismaService } from '../../database/prisma.service';
import {
  GroupMemberRole,
  StudyGroupStatus,
  UserStatus,
  type Prisma,
  type StudyGroupEventKind,
  type StudyGroupVisibility,
} from '../../database/prisma/generated/client';
import type { BillingEntitlements } from '../../modules/subscriptions/billing-entitlements.service';
import { ROLE_TO_API } from '../../modules/groups/group-rules';
import type { GroupRole } from '../../modules/groups/groups.constants';
import { emailNotVerified, groupNotFound, groupSuspended, notAllowed } from './groups.errors';

// Lookups and checks shared by the candidate study group services.

/** A group as the services check it, with the candidate's role (null: not a member). */
export interface GroupAccess {
  readonly id: string;
  readonly name: string;
  readonly status: StudyGroupStatus;
  readonly visibility: StudyGroupVisibility;
  readonly memberLimit: number;
  readonly examId: string | null;
  readonly conversationId: string;
  readonly role: GroupRole | null;
  readonly memberCount: number;
  readonly pendingInvitations: number;
}

/** The group (never a deleted one) and the candidate's place in it; 404 when unknown. */
export async function loadGroup(
  prisma: PrismaService,
  userId: string,
  groupId: string,
): Promise<GroupAccess> {
  const group = await prisma.studyGroup.findFirst({
    where: { id: groupId, status: { not: StudyGroupStatus.DELETED } },
    select: {
      id: true,
      name: true,
      status: true,
      visibility: true,
      memberLimit: true,
      examId: true,
      conversation: { select: { id: true } },
      members: { where: { userId }, select: { role: true } },
      _count: { select: { members: true, invitations: { where: { status: 'PENDING' } } } },
    },
  });
  if (!group?.conversation) throw groupNotFound();
  const role = group.members[0]?.role;
  return {
    id: group.id,
    name: group.name,
    status: group.status,
    visibility: group.visibility,
    memberLimit: group.memberLimit,
    examId: group.examId,
    conversationId: group.conversation.id,
    role: role ? ROLE_TO_API[role] : null,
    memberCount: group._count.members,
    pendingInvitations: group._count.invitations,
  };
}

/** Members only: everyone else gets a 404 (the group is not theirs to see). */
export function requireMember(group: GroupAccess): GroupRole {
  if (!group.role) throw groupNotFound();
  return group.role;
}

/** Changes need an active group. */
export function requireActive(group: GroupAccess): void {
  if (group.status !== StudyGroupStatus.ACTIVE) throw groupSuspended();
}

export function requireAbility(isAllowed: boolean, message?: string): void {
  if (!isAllowed) throw notAllowed(message);
}

export interface CandidateStanding {
  readonly emailVerified: boolean;
  /** Groups their plan lets them be the admin of (0: the plan doesn't allow groups). */
  readonly groupsMax: number;
  readonly ownedGroups: number;
}

/** What creating a group depends on: email, the plan's group limit and groups owned now. */
export async function standingOf(
  prisma: PrismaService,
  userId: string,
  entitlements: Pick<BillingEntitlements, 'limits'>,
): Promise<CandidateStanding> {
  const [user, limits, ownedGroups] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { emailVerifiedAt: true },
    }),
    entitlements.limits(userId),
    prisma.groupMember.count({
      where: {
        userId,
        role: GroupMemberRole.OWNER,
        group: { status: { not: StudyGroupStatus.DELETED } },
      },
    }),
  ]);
  return {
    emailVerified: Boolean(user?.emailVerifiedAt),
    groupsMax: limits.studyGroupsMax,
    ownedGroups,
  };
}

/** Joining or accepting needs a confirmed email on an active account. */
export async function requireEligible(prisma: PrismaService, userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { emailVerifiedAt: true, status: true },
  });
  if (!user || user.status !== UserStatus.ACTIVE) throw notAllowed();
  if (!user.emailVerifiedAt) throw emailNotVerified();
}

/** Ids of everyone blocked by, or blocking, this person. */
export async function blockedIdsOf(
  prisma: Pick<PrismaService, 'userBlock'>,
  userId: string,
): Promise<string[]> {
  const blocks = await prisma.userBlock.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return [...new Set(blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId)))];
}

/** A line in the group's history (shown to administrators). */
export function recordEvent(
  tx: Prisma.TransactionClient,
  event: {
    readonly groupId: string;
    readonly kind: StudyGroupEventKind;
    readonly actorId?: string | null;
    readonly administratorId?: string | null;
    readonly subjectId?: string | null;
    readonly reason?: string | null;
  },
): Promise<unknown> {
  return tx.studyGroupEvent.create({
    data: {
      groupId: event.groupId,
      kind: event.kind,
      actorId: event.actorId ?? null,
      administratorId: event.administratorId ?? null,
      subjectId: event.subjectId ?? null,
      reason: event.reason ?? null,
    },
  });
}

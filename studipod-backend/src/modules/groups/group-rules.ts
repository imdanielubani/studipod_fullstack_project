import {
  GroupMemberRole,
  StudyGroupEventKind,
  StudyGroupStatus,
  StudyGroupVisibility,
} from '../../database/prisma/generated/client';
import {
  GROUP_RULES,
  type CantCreateReason,
  type GroupEventKind,
  type GroupRole,
  type GroupStatus,
  type GroupVisibility,
} from './groups.constants';

// Pure rules for study groups: who may do what by role, who may create a group, the
// member limit, initials, and the stored values each wire value maps to.

export const ROLE_TO_API: Record<GroupMemberRole, GroupRole> = {
  [GroupMemberRole.OWNER]: 'owner',
  [GroupMemberRole.MODERATOR]: 'moderator',
  [GroupMemberRole.MEMBER]: 'member',
};

export const ROLE_FROM_API: Record<GroupRole, GroupMemberRole> = {
  owner: GroupMemberRole.OWNER,
  moderator: GroupMemberRole.MODERATOR,
  member: GroupMemberRole.MEMBER,
};

export const VISIBILITY_TO_API: Record<StudyGroupVisibility, GroupVisibility> = {
  [StudyGroupVisibility.OPEN]: 'open',
  [StudyGroupVisibility.INVITE_ONLY]: 'inviteOnly',
};

export const VISIBILITY_FROM_API: Record<GroupVisibility, StudyGroupVisibility> = {
  open: StudyGroupVisibility.OPEN,
  inviteOnly: StudyGroupVisibility.INVITE_ONLY,
};

export const STATUS_TO_API: Record<StudyGroupStatus, GroupStatus> = {
  [StudyGroupStatus.ACTIVE]: 'active',
  [StudyGroupStatus.SUSPENDED]: 'suspended',
  [StudyGroupStatus.DELETED]: 'deleted',
};

export const STATUS_FROM_API: Record<GroupStatus, StudyGroupStatus> = {
  active: StudyGroupStatus.ACTIVE,
  suspended: StudyGroupStatus.SUSPENDED,
  deleted: StudyGroupStatus.DELETED,
};

export const EVENT_TO_API: Record<StudyGroupEventKind, GroupEventKind> = {
  [StudyGroupEventKind.CREATED]: 'created',
  [StudyGroupEventKind.UPDATED]: 'updated',
  [StudyGroupEventKind.SUSPENDED]: 'suspended',
  [StudyGroupEventKind.RESTORED]: 'restored',
  [StudyGroupEventKind.DELETED]: 'deleted',
  [StudyGroupEventKind.OWNERSHIP_TRANSFERRED]: 'ownershipTransferred',
  [StudyGroupEventKind.MEMBER_REMOVED]: 'memberRemoved',
};

/** Owner and moderators run the group day to day. */
const isLead = (role: GroupRole | null): boolean => role === 'owner' || role === 'moderator';

/** What a member's role lets them do. `null`: not a member. */
export interface GroupAbilities {
  /** Change the name, about, visibility and exam. */
  readonly edit: boolean;
  readonly delete: boolean;
  readonly invite: boolean;
  /** Remove members (moderators: plain members only). */
  readonly removeMembers: boolean;
  /** Make someone a moderator or a member again. */
  readonly changeRoles: boolean;
  /** Hand the group to another member. */
  readonly transfer: boolean;
}

export function abilitiesOf(role: GroupRole | null): GroupAbilities {
  const isOwner = role === 'owner';
  return {
    edit: isLead(role),
    delete: isOwner,
    invite: isLead(role),
    removeMembers: isLead(role),
    changeRoles: isOwner,
    transfer: isOwner,
  };
}

/**
 * Whether `actor` may remove `target`: the owner removes anyone else; a moderator removes
 * plain members only; nobody removes themselves this way (they leave).
 */
export function canRemove(actor: GroupRole | null, target: GroupRole): boolean {
  if (actor === 'owner') return target !== 'owner';
  if (actor === 'moderator') return target === 'member';
  return false;
}

/** Only the owner changes roles, and never their own (they transfer instead). */
export function canChangeRole(actor: GroupRole | null, target: GroupRole): boolean {
  return actor === 'owner' && target !== 'owner';
}

/**
 * Why this candidate can't create a group now, or null when they can: a confirmed email
 * first, then a plan that allows groups (`groupsMax` from their plan, 0 on Free), then the
 * number of groups they already own.
 */
export function cantCreateReason(check: {
  readonly emailVerified: boolean;
  readonly groupsMax: number;
  readonly ownedGroups: number;
}): CantCreateReason | null {
  if (!check.emailVerified) return 'emailNotVerified';
  if (check.groupsMax <= 0) return 'planRequired';
  if (check.ownedGroups >= check.groupsMax) return 'groupLimit';
  return null;
}

/** Spots left for members and invitations (never below zero). */
export function spotsLeft(group: {
  readonly memberLimit: number;
  readonly memberCount: number;
  readonly pendingInvitations: number;
}): number {
  return Math.max(0, group.memberLimit - group.memberCount - group.pendingInvitations);
}

/** "Final FRCA, Sep 2027" → "FF": the first letters of the first two words with letters. */
export function groupInitials(name: string): string {
  const words = name
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => /\p{L}/u.test(word))
    .slice(0, 2);
  const letters = words.map((word) => [...word][0] ?? '').join('');
  return (letters || name.trim().charAt(0)).toUpperCase();
}

/**
 * Who takes over a group when its owner's account is erased: the longest-standing moderator,
 * else the longest-standing member. Null when nobody is left (the group is deleted).
 */
export function successorOf<T extends { readonly role: GroupRole; readonly joinedAt: Date }>(
  members: readonly T[],
): T | null {
  const byTenure = [...members]
    .filter((member) => member.role !== 'owner')
    .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  return byTenure.find((member) => member.role === 'moderator') ?? byTenure[0] ?? null;
}

/** Trimmed text; empty becomes null. */
export function cleanDescription(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/** Where one slice of a list starts and how many rows it takes. */
export interface ListSlice {
  readonly skip: number;
  readonly take: number;
}

/**
 * One Discover page when the candidate's own groups come first (`includeJoined`): the slice
 * of their groups it holds, then the slice of the groups they aren't in that fills the rest.
 */
export function discoverWindow(
  page: number,
  pageSize: number,
  joinedTotal: number,
): { readonly joined: ListSlice; readonly others: ListSlice } {
  const start = (page - 1) * pageSize;
  const joinedTake = Math.max(0, Math.min(pageSize, joinedTotal - start));
  return {
    joined: { skip: Math.min(start, joinedTotal), take: joinedTake },
    others: { skip: Math.max(0, start - joinedTotal), take: pageSize - joinedTake },
  };
}

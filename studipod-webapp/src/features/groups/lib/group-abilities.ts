import type { GroupDetail, GroupMember } from '../api/contract';

export type MemberAction = 'makeModerator' | 'removeModerator' | 'makeOwner' | 'removeMember';

/**
 * What the candidate can do to one member, from the API's `can` and the two roles: the
 * owner changes roles, hands the group on and removes anyone; moderators remove plain
 * members only. Nobody acts on themselves or on the owner.
 */
export function memberActions(group: GroupDetail, member: GroupMember): MemberAction[] {
  if (member.isMe || member.role === 'owner') return [];
  const actions: MemberAction[] = [];
  if (group.can.changeRoles) {
    actions.push(member.role === 'moderator' ? 'removeModerator' : 'makeModerator');
  }
  if (group.can.transfer) actions.push('makeOwner');
  if (group.can.removeMembers && (group.myRole === 'owner' || member.role === 'member')) {
    actions.push('removeMember');
  }
  return actions;
}

/** Leaving needs the group handed on first when the owner isn't the last one in it. */
export function mustTransferBeforeLeaving(group: GroupDetail): boolean {
  return group.myRole === 'owner' && group.memberCount > 1;
}

/**
 * Report group: members who aren't the owner, and visitors to an open, active group. The
 * owner, and someone only invited to an invite-only group, can't.
 */
export function canReportGroup(
  group: Pick<GroupDetail, 'myRole' | 'visibility' | 'status'>,
): boolean {
  if (group.myRole === 'owner') return false;
  if (group.myRole !== null) return true;
  return group.visibility === 'open' && group.status === 'active';
}

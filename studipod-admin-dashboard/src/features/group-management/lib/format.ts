import { format } from 'date-fns';

import type { BadgeTone } from '@/components/ui/badge';
import { formatClockAt } from '@/lib/clock';

import type {
  GroupAction,
  GroupDetail,
  GroupEvent,
  GroupRole,
  GroupStatus,
  GroupVisibility,
} from '../api/contract';

/** Shown where a group has no value (no exam, no description). */
export const NOT_SET = 'Not set';

const numberFormat = new Intl.NumberFormat('en-GB');
export const formatCount = (value: number) => numberFormat.format(value);

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** "19 Jun 2026". */
export const formatDay = (iso: string) => format(new Date(iso), 'd MMM yyyy');
/** "19 Jun 2026, 9:38 AM". */
export const formatDateTime = (iso: string) => `${formatDay(iso)}, ${formatClockAt(iso)}`;

export const STATUS_LABELS: Record<GroupStatus, string> = {
  active: 'Active',
  suspended: 'Suspended',
  deleted: 'Deleted',
};

export const STATUS_TONES: Record<GroupStatus, BadgeTone> = {
  active: 'success',
  suspended: 'danger',
  deleted: 'neutral',
};

export const VISIBILITY_LABELS: Record<GroupVisibility, string> = {
  open: 'Open',
  inviteOnly: 'Invite only',
};

export const VISIBILITY_DETAILS: Record<GroupVisibility, string> = {
  open: 'Open: shown in Discover for its exam, anyone can join',
  inviteOnly: 'Invite only: people join when invited',
};

export const ROLE_LABELS: Record<GroupRole, string> = {
  owner: 'Admin',
  moderator: 'Moderator',
  member: 'Member',
};

export const ROLE_TONES: Record<GroupRole, BadgeTone> = {
  owner: 'brand',
  moderator: 'info',
  member: 'neutral',
};

/** "6 of 50". */
export const formatMembers = (group: Pick<GroupDetail, 'memberCount' | 'memberLimit'>) =>
  `${formatCount(group.memberCount)} of ${formatCount(group.memberLimit)}`;

/** What an administrator can do to a group in this status (the API checks again). */
export function actionsFor(status: GroupStatus): ReadonlyArray<GroupAction> {
  switch (status) {
    case 'active':
      return ['suspend', 'delete', 'removeMember', 'transfer'];
    case 'suspended':
      return ['restore', 'delete', 'removeMember', 'transfer'];
    case 'deleted':
      return [];
  }
}

/** Who did it: the administrator, the candidate, or StudiPod itself. */
function doer(entry: GroupEvent): string {
  if (entry.administrator) return entry.administrator.fullName;
  return entry.actor?.fullName ?? 'StudiPod';
}

const subjectName = (entry: GroupEvent) => entry.subject?.fullName ?? 'a former member';

/** One line of the group's history ("Kemi Adeyemi suspended the group"). */
export function historyText(entry: GroupEvent): string {
  const who = doer(entry);
  switch (entry.kind) {
    case 'created':
      return `${who} created the group`;
    case 'updated':
      return `${who} changed the group’s details`;
    case 'suspended':
      return `${who} suspended the group`;
    case 'restored':
      return `${who} restored the group`;
    case 'deleted':
      return entry.administrator || entry.actor
        ? `${who} deleted the group`
        : 'The group was deleted when its last member left';
    case 'ownershipTransferred':
      return `${who} made ${subjectName(entry)} the group admin`;
    case 'memberRemoved':
      return `${who} removed ${subjectName(entry)}`;
  }
}

/** "Suspended on 12 Dec 2026: Members kept sharing paid exam dumps." */
export function suspensionLine(suspension: NonNullable<GroupDetail['suspension']>): string {
  const reason = suspension.reason ? ` ${suspension.reason}` : '';
  return `Suspended on ${formatDay(suspension.at)}.${reason}`;
}

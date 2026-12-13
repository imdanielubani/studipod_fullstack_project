import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import {
  GroupInvitationStatus,
  type GroupMemberRole,
  type Prisma,
  type StudyGroupStatus,
  type StudyGroupVisibility,
} from '../../database/prisma/generated/client';
import {
  abilitiesOf,
  groupInitials,
  ROLE_TO_API,
  spotsLeft,
  VISIBILITY_TO_API,
  type GroupAbilities,
} from '../../modules/groups/group-rules';
import type {
  CantCreateReason,
  GroupRole,
  GroupVisibility,
} from '../../modules/groups/groups.constants';
import { fullName } from '../../modules/matching/matching-pool.service';
import { initialsOf } from '../partners/partner-views';

// How study groups are shown to candidates.

export interface GroupPersonView {
  readonly id: string;
  readonly fullName: string;
  readonly firstName: string;
  readonly initials: string;
  readonly avatarUrl: string | null;
}

export interface GroupMemberView extends GroupPersonView {
  readonly role: GroupRole;
  readonly joinedAt: string;
  readonly isMe: boolean;
}

export interface GroupSummaryView {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly description: string | null;
  readonly exam: { readonly id: string; readonly name: string } | null;
  readonly visibility: GroupVisibility;
  /** Candidates never see deleted groups. */
  readonly status: 'active' | 'suspended';
  readonly memberCount: number;
  readonly memberLimit: number;
  /** Members plus pending invitations reached the limit: nobody else can join. */
  readonly isFull: boolean;
  /** The candidate's role; null when they aren't a member. */
  readonly myRole: GroupRole | null;
  /** The group chat in Messages; null when they aren't a member. */
  readonly conversationId: string | null;
  readonly createdAt: string;
}

export interface PendingInvitationView {
  readonly id: string;
  readonly invitee: GroupPersonView;
  readonly invitedBy: GroupPersonView | null;
  readonly createdAt: string;
}

export interface GroupDetailView extends GroupSummaryView {
  readonly owner: GroupPersonView | null;
  /**
   * Owner first, then moderators, then members, each by when they joined. Members only:
   * empty for anyone else (they see `owner` and `memberCount`).
   */
  readonly members: readonly GroupMemberView[];
  /** The candidate's own pending invitation to this group, if any. */
  readonly myInvitationId: string | null;
  /** Owner and moderators only (empty for everyone else). */
  readonly pendingInvitations: readonly PendingInvitationView[];
  readonly can: GroupAbilities & {
    readonly join: boolean;
    readonly leave: boolean;
    /** Write in the group chat (members of an active group). */
    readonly write: boolean;
  };
}

export interface MyGroupsView {
  readonly items: readonly GroupSummaryView[];
  readonly canCreate: boolean;
  readonly cantCreateReason: CantCreateReason | null;
  /** Groups the candidate owns now (deleted ones don't count). */
  readonly ownedCount: number;
  readonly ownedLimit: number;
  /** Invitations waiting for the candidate's answer. */
  readonly invitationsCount: number;
}

export interface DiscoverPageView {
  readonly items: readonly GroupSummaryView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface InvitationView {
  readonly id: string;
  readonly group: GroupSummaryView;
  readonly invitedBy: GroupPersonView | null;
  readonly createdAt: string;
}

export interface InviteResultView {
  readonly invited: readonly { readonly invitationId: string; readonly userId: string }[];
  readonly skipped: readonly {
    readonly userId: string;
    readonly reason: 'alreadyMember' | 'alreadyInvited' | 'notPartner' | 'unavailable';
  }[];
}

/** The columns a group summary is drawn from. */
export const GROUP_SELECT = {
  id: true,
  name: true,
  description: true,
  examId: true,
  visibility: true,
  status: true,
  memberLimit: true,
  createdAt: true,
  conversation: { select: { id: true } },
  _count: {
    select: {
      members: true,
      invitations: { where: { status: GroupInvitationStatus.PENDING } },
    },
  },
} as const satisfies Prisma.StudyGroupSelect;

export interface GroupRow {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly examId: string | null;
  readonly visibility: StudyGroupVisibility;
  readonly status: StudyGroupStatus;
  readonly memberLimit: number;
  readonly createdAt: Date;
  readonly conversation: { readonly id: string } | null;
  readonly _count: { readonly members: number; readonly invitations: number };
}

export const PERSON_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  photoKey: true,
} as const;

export interface PersonRow {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly photoKey: string | null;
}

export function personView(person: PersonRow, storage: ObjectStorage): GroupPersonView {
  return {
    id: person.id,
    fullName: fullName(person),
    firstName: person.firstName.trim(),
    initials: initialsOf(person),
    avatarUrl: storage.publicUrlOrNull(person.photoKey),
  };
}

export function summaryView(
  row: GroupRow,
  myRole: GroupMemberRole | null,
  catalogue: CatalogueSnapshot,
): GroupSummaryView {
  const exam = row.examId ? catalogue.exam(row.examId) : null;
  const left = spotsLeft({
    memberLimit: row.memberLimit,
    memberCount: row._count.members,
    pendingInvitations: row._count.invitations,
  });
  return {
    id: row.id,
    name: row.name,
    initials: groupInitials(row.name),
    description: row.description,
    exam: exam ? { id: exam.id, name: exam.name } : null,
    visibility: VISIBILITY_TO_API[row.visibility],
    status: row.status === 'SUSPENDED' ? 'suspended' : 'active',
    memberCount: row._count.members,
    memberLimit: row.memberLimit,
    isFull: left === 0,
    myRole: myRole ? ROLE_TO_API[myRole] : null,
    conversationId: myRole ? (row.conversation?.id ?? null) : null,
    createdAt: row.createdAt.toISOString(),
  };
}

const ROLE_ORDER: Record<GroupRole, number> = { owner: 0, moderator: 1, member: 2 };

export function memberViews(
  rows: readonly { role: GroupMemberRole; joinedAt: Date; user: PersonRow }[],
  userId: string,
  storage: ObjectStorage,
): GroupMemberView[] {
  return rows
    .map((row) => ({
      ...personView(row.user, storage),
      role: ROLE_TO_API[row.role],
      joinedAt: row.joinedAt.toISOString(),
      isMe: row.user.id === userId,
    }))
    .sort(
      (a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.joinedAt.localeCompare(b.joinedAt),
    );
}

/** What the candidate can do in a group, from their role and its state. */
export function detailAbilities(
  role: GroupRole | null,
  group: { readonly status: StudyGroupStatus; readonly visibility: StudyGroupVisibility },
  isFull: boolean,
  /** Under their membership cap and not kept out by a removal (non-members only). */
  joinable: boolean,
): GroupDetailView['can'] {
  const isActive = group.status === 'ACTIVE';
  const base = abilitiesOf(isActive ? role : null);
  return {
    ...base,
    // A suspended group can still be deleted by its owner.
    delete: role === 'owner',
    join: role === null && isActive && group.visibility === 'OPEN' && !isFull && joinable,
    leave: role !== null,
    write: role !== null && isActive,
  };
}

/**
 * Groups API (studipod-backend `/v1/groups`): study groups for an exam, their members and
 * invitations. Each group has one chat in Messages (`conversationId`). Every time is an
 * ISO 8601 UTC string.
 */

export const GROUP_VISIBILITIES = ['open', 'inviteOnly'] as const;
export type GroupVisibility = (typeof GROUP_VISIBILITIES)[number];

export const GROUP_ROLES = ['owner', 'moderator', 'member'] as const;
export type GroupRole = (typeof GROUP_ROLES)[number];

/** What the owner can change another member's role to. */
export const ASSIGNABLE_ROLES = ['moderator', 'member'] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

/** Suspended by StudiPod: read-only; members can only leave (the owner can delete). */
export const GROUP_STATUSES = ['active', 'suspended'] as const;
export type GroupStatus = (typeof GROUP_STATUSES)[number];

/** Why the candidate can't create a group, checked in this order. */
export const CANT_CREATE_REASONS = ['emailNotVerified', 'planRequired', 'groupLimit'] as const;
export type CantCreateReason = (typeof CANT_CREATE_REASONS)[number];

/** Why someone wasn't invited (the others in the same request still are). */
export const INVITE_SKIP_REASONS = [
  'alreadyMember',
  'alreadyInvited',
  'notPartner',
  'unavailable',
] as const;
export type InviteSkipReason = (typeof INVITE_SKIP_REASONS)[number];

/** Why a group is reported; Something else needs details. */
export const GROUP_REPORT_REASONS = ['spam', 'harassment', 'offensive', 'other'] as const;
export type GroupReportReason = (typeof GROUP_REPORT_REASONS)[number];

export const GROUP_RULES = {
  nameMin: 3,
  nameMax: 60,
  descriptionMax: 500,
  memberLimit: 50,
  maxOwnedGroups: 10,
  maxInvitesPerRequest: 20,
  discoverPageSize: 20,
  reportDetailsMax: 500,
} as const;

export type GroupPerson = {
  id: string;
  fullName: string;
  firstName: string;
  initials: string;
  avatarUrl: string | null;
};

export type GroupMember = GroupPerson & { role: GroupRole; joinedAt: string; isMe: boolean };

export type GroupExam = { id: string; name: string };

export type GroupSummary = {
  id: string;
  name: string;
  initials: string;
  description: string | null;
  exam: GroupExam | null;
  visibility: GroupVisibility;
  status: GroupStatus;
  memberCount: number;
  memberLimit: number;
  /** Members plus pending invitations reached the limit: nobody else can join. */
  isFull: boolean;
  /** Null when the candidate isn't a member. */
  myRole: GroupRole | null;
  /** The group chat in Messages; null when the candidate isn't a member. */
  conversationId: string | null;
  createdAt: string;
};

export type PendingInvitation = {
  id: string;
  invitee: GroupPerson;
  invitedBy: GroupPerson | null;
  createdAt: string;
};

/** What the candidate may do here: every button follows it. */
export type GroupAbilities = {
  edit: boolean;
  delete: boolean;
  invite: boolean;
  /** Moderators remove plain members only. */
  removeMembers: boolean;
  changeRoles: boolean;
  transfer: boolean;
  join: boolean;
  leave: boolean;
  /** Write in the group chat. */
  write: boolean;
};

export type GroupDetail = GroupSummary & {
  owner: GroupPerson | null;
  /** Owner first, then moderators, then members. Only members see it; empty otherwise. */
  members: GroupMember[];
  /** The candidate's own pending invitation to this group. */
  myInvitationId: string | null;
  /** Owner and moderators only; empty otherwise. */
  pendingInvitations: PendingInvitation[];
  can: GroupAbilities;
};

export type MyGroups = {
  items: GroupSummary[];
  canCreate: boolean;
  cantCreateReason: CantCreateReason | null;
  ownedCount: number;
  ownedLimit: number;
  invitationsCount: number;
};

export type DiscoverGroupsPage = {
  items: GroupSummary[];
  total: number;
  page: number;
  pageSize: number;
};

export type DiscoverGroupsQuery = {
  examId?: string;
  page?: number;
  /**
   * Also list the active groups for those exams the candidate is in (invite-only ones too),
   * first and with `myRole` set. Home › Study groups asks for it; Groups › Discover doesn't.
   */
  includeJoined?: boolean;
};

export type GroupInvitation = {
  id: string;
  group: GroupSummary;
  invitedBy: GroupPerson | null;
  createdAt: string;
};

export type InviteResult = {
  invited: { invitationId: string; userId: string }[];
  skipped: { userId: string; reason: InviteSkipReason }[];
};

export type NewGroup = {
  name: string;
  description?: string;
  examId?: string;
  visibility: GroupVisibility;
};

/** Send any of them; null clears the about or the exam (not while open). */
export type GroupChange = {
  name?: string;
  description?: string | null;
  examId?: string | null;
  visibility?: GroupVisibility;
};

/**
 * A report about a whole group. Members who aren't the owner can send one, and so can
 * visitors to an open, active group. `details` is required for Something else; `alsoLeave`
 * (members only) leaves the group in the same step.
 */
export type GroupReport = {
  reason: GroupReportReason;
  details?: string;
  alsoLeave?: boolean;
};

export interface GroupsApi {
  mine(): Promise<MyGroups>;
  discover(query?: DiscoverGroupsQuery): Promise<DiscoverGroupsPage>;
  invitations(): Promise<GroupInvitation[]>;
  create(group: NewGroup): Promise<GroupDetail>;
  accept(invitationId: string): Promise<GroupDetail>;
  decline(invitationId: string): Promise<void>;
  detail(id: string): Promise<GroupDetail>;
  update(id: string, change: GroupChange): Promise<GroupDetail>;
  remove(id: string): Promise<void>;
  join(id: string): Promise<GroupDetail>;
  leave(id: string): Promise<void>;
  invite(id: string, userIds: readonly string[]): Promise<InviteResult>;
  cancelInvitation(id: string, invitationId: string): Promise<void>;
  removeMember(id: string, userId: string): Promise<void>;
  changeRole(id: string, userId: string, role: AssignableRole): Promise<GroupDetail>;
  transfer(id: string, userId: string): Promise<GroupDetail>;
  report(id: string, report: GroupReport): Promise<void>;
}

export const GROUPS_ERROR_CODES = {
  notFound: 'groups.not_found',
  emailNotVerified: 'groups.email_not_verified',
  planRequired: 'groups.plan_required',
  limitReached: 'groups.limit_reached',
  notAllowed: 'groups.not_allowed',
  suspended: 'groups.suspended',
  full: 'groups.full',
  alreadyMember: 'groups.already_member',
  inviteOnly: 'groups.invite_only',
  ownerMustTransfer: 'groups.owner_must_transfer',
  invitationClosed: 'groups.invitation_closed',
  /** Removed from the group: only a new invitation lets them back in. */
  removed: 'groups.removed',
  /** In the most groups one candidate can join (`meta.limit`). */
  membershipLimit: 'groups.membership_limit',
  /** This candidate has reported the group already. */
  alreadyReported: 'groups.already_reported',
  /** Owners can't report their own group. */
  ownerCannotReport: 'groups.owner_cannot_report',
  validationFailed: 'common.validation_failed',
  /** Client-side: this build has no API. */
  unavailable: 'groups.unavailable',
} as const;

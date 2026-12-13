// Study groups: wire values, limits, error codes and audit event names. Shared by the
// candidate routes (tag "Groups"), Messages and the admin Group Management routes.

export const GROUP_VISIBILITIES = ['open', 'inviteOnly'] as const;
export type GroupVisibility = (typeof GROUP_VISIBILITIES)[number];

export const GROUP_ROLES = ['owner', 'moderator', 'member'] as const;
export type GroupRole = (typeof GROUP_ROLES)[number];

/** What the owner can change another member's role to. */
export const ASSIGNABLE_ROLES = ['moderator', 'member'] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

/** Candidates never see deleted groups; administrators do. */
export const GROUP_STATUSES = ['active', 'suspended', 'deleted'] as const;
export type GroupStatus = (typeof GROUP_STATUSES)[number];

/** Why a candidate can't create a group, in the order they are checked. */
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

export const GROUP_EVENT_KINDS = [
  'created',
  'updated',
  'suspended',
  'restored',
  'deleted',
  'ownershipTransferred',
  'memberRemoved',
] as const;
export type GroupEventKind = (typeof GROUP_EVENT_KINDS)[number];

/** A report about a whole group: open until an administrator resolves it. */
export const GROUP_REPORT_STATUSES = ['open', 'resolved'] as const;
export type GroupReportStatus = (typeof GROUP_REPORT_STATUSES)[number];

export const GROUP_RULES = {
  nameMin: 3,
  nameMax: 60,
  descriptionMax: 500,
  /** Members plus pending invitations, for every new group. */
  memberLimit: 50,
  /** Groups one candidate may own at a time (active or suspended; deleted ones don't count). */
  maxOwnedGroups: 10,
  /** Groups one candidate may be a member of at a time (owned ones included). */
  maxMemberships: 50,
  /** People invited in one request. */
  maxInvitesPerRequest: 20,
  discoverPageSize: 20,
  adminPageSize: 20,
  /** The highest page number a list accepts. */
  maxPage: 500,
  searchMaxLength: 100,
  /** An administrator's reason for a change. */
  reasonMax: 1000,
  /** Latest history entries and reports on the admin detail page. */
  adminHistoryLimit: 50,
  /** A candidate's details when reporting a group. */
  reportDetailsMax: 500,
  /** An administrator's note when resolving a group report. */
  resolutionNoteMax: 500,
} as const;

export const GROUPS_ERROR_CODES = {
  notFound: 'groups.not_found',
  /** Creating, joining or accepting needs a confirmed email address. */
  emailNotVerified: 'groups.email_not_verified',
  /** Creating a group needs the Plus plan. */
  planRequired: 'groups.plan_required',
  /** The candidate already owns the most groups allowed. */
  limitReached: 'groups.limit_reached',
  /** The candidate's role in the group doesn't allow this. */
  notAllowed: 'groups.not_allowed',
  /** The group is suspended: read-only until StudiPod restores it. */
  suspended: 'groups.suspended',
  /** Members plus pending invitations reached the member limit. */
  full: 'groups.full',
  alreadyMember: 'groups.already_member',
  /** Joining directly needs an open group; invite-only groups need an invitation. */
  inviteOnly: 'groups.invite_only',
  /** The owner must hand the group to someone else before leaving. */
  ownerMustTransfer: 'groups.owner_must_transfer',
  /** The invitation was already answered or withdrawn. */
  invitationClosed: 'groups.invitation_closed',
  /** An owner, moderator or administrator removed them; only a new invitation lets them back. */
  removed: 'groups.removed',
  /** The candidate is already in the most groups allowed. */
  membershipLimit: 'groups.membership_limit',
  /** The owner can't report their own group (they can edit or delete it). */
  ownerCannotReport: 'groups.owner_cannot_report',
  /** This person's earlier report about the group is still open. */
  alreadyReported: 'groups.already_reported',
} as const;

/** Admin Group Management audit events. Each carries `metadata.groupId`. */
export const ADMIN_GROUPS_AUDIT = {
  suspended: 'admin.groups.suspended',
  restored: 'admin.groups.restored',
  deleted: 'admin.groups.deleted',
  memberRemoved: 'admin.groups.member_removed',
  ownershipTransferred: 'admin.groups.ownership_transferred',
  reportResolved: 'admin.groups.report_resolved',
} as const;

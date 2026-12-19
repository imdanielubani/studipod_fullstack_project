const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;

/** Admin users and Roles & permissions. */
export const TEAM_RULES = {
  pageSize: 20,
  maxPageSize: 50,
  maxPage: 500,
  searchMaxLength: 100,
  nameMax: 100,
  reasonMax: 1000,
  roleNameMin: 2,
  roleNameMax: 60,
  roleDescriptionMax: 300,
  /** Latest events shown on an administrator's page. */
  recentActivity: 10,

  // The emailed code for each change (the same rules as Users and Feed).
  codeLength: 6,
  codeTtlMs: 10 * MINUTE_MS,
  resendCooldownMs: MINUTE_MS,
  maxResends: 3,
  maxCodeAttempts: 5,
  challengeTtlMs: 30 * MINUTE_MS,
} as const;

export const ADMINISTRATOR_STATUSES = ['active', 'invited', 'suspended', 'no_role'] as const;
export type AdministratorListStatus = (typeof ADMINISTRATOR_STATUSES)[number];
export const ADMINISTRATOR_FILTERS = ['all', ...ADMINISTRATOR_STATUSES] as const;
export type AdministratorFilter = (typeof ADMINISTRATOR_FILTERS)[number];

export const TEAM_ERROR_CODES = {
  notYourself: 'admin_team.not_yourself',
  lastSuperAdmin: 'admin_team.last_super_admin',
  superAdminOnly: 'admin_team.super_admin_only',
  permissionNotHeld: 'admin_team.permission_not_held',
  ownRole: 'admin_team.own_role',
  systemRole: 'admin_team.system_role',
  roleInUse: 'admin_team.role_in_use',
  emailTaken: 'admin_team.email_taken',
  roleNameTaken: 'admin_team.role_name_taken',
  invalidState: 'admin_team.invalid_state',
} as const;

/** Audit log event names. */
export const TEAM_AUDIT = {
  codeSent: 'admin.team.code_sent',
  codeFailed: 'admin.team.code_failed',
  invited: 'admin.team.invited',
  invitationResent: 'admin.team.invitation_resent',
  invitationRevoked: 'admin.team.invitation_revoked',
  invitationAccepted: 'admin.team.invitation_accepted',
  roleChanged: 'admin.team.role_changed',
  suspended: 'admin.team.suspended',
  reactivated: 'admin.team.reactivated',
  removed: 'admin.team.removed',
  roleCreated: 'admin.team.role_created',
  roleUpdated: 'admin.team.role_updated',
  roleDeleted: 'admin.team.role_deleted',
} as const;

/** Reasons stored on sessions ended by a team change. */
export const TEAM_SESSION_REASONS = {
  suspended: 'SUSPENDED',
  removed: 'REMOVED',
  roleChanged: 'ROLE_CHANGED',
} as const;

/** Where the invitation link opens in the admin dashboard. */
export const INVITATION_PATH = '/accept-invite';

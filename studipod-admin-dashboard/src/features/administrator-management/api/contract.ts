import { z } from 'zod';

/**
 * Platform › Admin & Security › Admin users. Implemented in studipod-backend under
 * /api/v1/admin/administrators and /api/v1/admin/team/challenges. Reading needs admins.view;
 * every change needs admins.manage too. Inviting, changing a role, suspending, reactivating
 * and removing email the acting administrator a 6-digit code (10 minutes, resend after
 * 60 seconds, 3 resends, 5 tries; after the last wrong code they are signed out and locked).
 * Accepting an invitation is public: /api/v1/admin/auth/invitations.
 */
const enc = encodeURIComponent;

export const ADMINISTRATOR_STATUSES = ['active', 'invited', 'suspended', 'no_role'] as const;
export type AdministratorStatus = (typeof ADMINISTRATOR_STATUSES)[number];

/** The status tabs: everyone, or one status. */
export const ADMINISTRATOR_FILTERS = ['all', ...ADMINISTRATOR_STATUSES] as const;
export type AdministratorFilter = (typeof ADMINISTRATOR_FILTERS)[number];

/** What a confirmed code carried out. */
export const TEAM_PURPOSES = [
  'invite',
  'change_role',
  'suspend',
  'reactivate',
  'remove',
  'update_role',
  'delete_role',
] as const;
export type TeamPurpose = (typeof TEAM_PURPOSES)[number];

/** Limits the backend applies. */
export const TEAM_LIMITS = {
  name: 100,
  email: 254,
  reason: 1000,
  search: 100,
  codeLength: 6,
} as const;

/** Work addresses only: invitations go to this domain. */
export const STAFF_EMAIL_DOMAIN = 'studipod.com';

/** Error codes the team screens branch on. */
export const TEAM_ERROR_CODES = {
  notFound: 'NOT_FOUND',
  validation: 'VALIDATION_FAILED',
  forbidden: 'FORBIDDEN',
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
  codeIncorrect: 'CODE_INCORRECT',
  codeExpired: 'CODE_EXPIRED',
  challengeExpired: 'CHALLENGE_EXPIRED',
  resendTooSoon: 'RESEND_TOO_SOON',
  accountLocked: 'ACCOUNT_LOCKED',
  resetLinkInvalid: 'RESET_LINK_INVALID',
  passwordPolicy: 'PASSWORD_POLICY_VIOLATION',
} as const;

export type AdministratorListQuery = {
  status: AdministratorFilter;
  search: string;
  /** Only the holders of this role, or null for any role. */
  roleId: string | null;
  page: number;
};

export const DEFAULT_ADMINISTRATOR_QUERY: AdministratorListQuery = {
  status: 'all',
  search: '',
  roleId: null,
  page: 1,
};

function listQuery({ status, search, roleId, page }: AdministratorListQuery): string {
  const params = new URLSearchParams();
  const term = search.trim();
  if (term) params.set('q', term);
  if (status !== 'all') params.set('status', status);
  if (roleId) params.set('roleId', roleId);
  if (page > 1) params.set('page', String(page));
  const text = params.toString();
  return text ? `?${text}` : '';
}

export const ADMINISTRATORS_ENDPOINTS = {
  list: (query: AdministratorListQuery) => `admin/administrators${listQuery(query)}`,
  administrator: (id: string) => `admin/administrators/${enc(id)}`,
  invite: 'admin/administrators/invitations',
  changeRole: (id: string) => `admin/administrators/${enc(id)}/role`,
  suspend: (id: string) => `admin/administrators/${enc(id)}/suspend`,
  reactivate: (id: string) => `admin/administrators/${enc(id)}/reactivate`,
  remove: (id: string) => `admin/administrators/${enc(id)}/remove`,
  resendInvite: (id: string) => `admin/administrators/${enc(id)}/invitation/resend`,
  revokeInvite: (id: string) => `admin/administrators/${enc(id)}/invitation/revoke`,
  confirm: (challengeId: string) => `admin/team/challenges/${enc(challengeId)}/confirm`,
  resendCode: (challengeId: string) => `admin/team/challenges/${enc(challengeId)}/resend`,
  validateInvitation: 'admin/auth/invitations/validate',
  acceptInvitation: 'admin/auth/invitations/accept',
} as const;

const iso = z.string();
const count = z.number().int().min(0);

export const roleRefSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
  isSystem: z.boolean(),
});
export type RoleRef = z.infer<typeof roleRefSchema>;

export const administratorRowSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  initials: z.string(),
  email: z.string(),
  photoUrl: z.string().nullable(),
  jobTitle: z.string().nullable(),
  status: z.enum(ADMINISTRATOR_STATUSES),
  roles: z.array(roleRefSchema),
  /** Only while the status is "invited". */
  invite: z.object({ expiresAt: iso, expired: z.boolean() }).nullable(),
  lastSignInAt: iso.nullable(),
  lastActiveAt: iso.nullable(),
  createdAt: iso,
  isYou: z.boolean(),
});
export type AdministratorRow = z.infer<typeof administratorRowSchema>;

export const administratorPageSchema = z.object({
  items: z.array(administratorRowSchema),
  total: count,
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  /** With the search and role filter applied (for the tabs). */
  counts: z.object({
    all: count,
    active: count,
    invited: count,
    suspended: count,
    noRole: count,
  }),
});
export type AdministratorPage = z.infer<typeof administratorPageSchema>;

export const adminSessionSchema = z.object({
  id: z.string(),
  device: z.string().nullable(),
  ipAddress: z.string().nullable(),
  location: z.string().nullable(),
  createdAt: iso,
  lastUsedAt: iso,
});
export type AdminSessionSummary = z.infer<typeof adminSessionSchema>;

export const adminActivitySchema = z.object({
  id: z.string(),
  summary: z.string(),
  outcome: z.enum(['success', 'failure']),
  createdAt: iso,
});
export type AdminActivity = z.infer<typeof adminActivitySchema>;

/** What the signed-in administrator may do to this person, after every guard rail. */
export const administratorAbilitiesSchema = z.object({
  changeRole: z.boolean(),
  suspend: z.boolean(),
  reactivate: z.boolean(),
  remove: z.boolean(),
  resendInvite: z.boolean(),
  revokeInvite: z.boolean(),
});
export type AdministratorAbilities = z.infer<typeof administratorAbilitiesSchema>;

export const administratorDetailSchema = administratorRowSchema.extend({
  permissions: z.array(z.string()),
  invitedBy: z.object({ id: z.string(), fullName: z.string() }).nullable(),
  suspendedAt: iso.nullable(),
  suspendedReason: z.string().nullable(),
  accessRequested: z.boolean(),
  sessions: z.array(adminSessionSchema),
  recentActivity: z.array(adminActivitySchema),
  can: administratorAbilitiesSchema,
});
export type AdministratorDetail = z.infer<typeof administratorDetailSchema>;

/** A change waiting for the code emailed to the acting administrator. */
export const teamChallengeSchema = z.object({
  challengeId: z.string(),
  maskedEmail: z.string(),
  codeExpiresAt: iso,
  resendAvailableAt: iso,
});
export type TeamChallenge = z.infer<typeof teamChallengeSchema>;

export const teamConfirmResultSchema = z.object({
  purpose: z.enum(TEAM_PURPOSES),
  administratorId: z.string().nullable(),
  roleId: z.string().nullable(),
});
export type TeamConfirmResult = z.infer<typeof teamConfirmResultSchema>;

export const invitationInfoSchema = z.object({
  email: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  /** Role names. */
  roles: z.array(z.string()),
  /** Full name of who invited them. */
  invitedBy: z.string().nullable(),
  expiresAt: iso,
});
export type InvitationInfo = z.infer<typeof invitationInfoSchema>;

export type InviteInput = { firstName: string; lastName: string; email: string; roleId: string };

/** The changes that need a reason and an emailed code. */
export type AdministratorChange =
  | { kind: 'changeRole'; id: string; roleId: string; reason: string }
  | { kind: 'suspend' | 'reactivate' | 'remove'; id: string; reason: string };

export interface AdministratorsApi {
  listAdministrators(query: AdministratorListQuery): Promise<AdministratorPage>;
  getAdministrator(id: string): Promise<AdministratorDetail>;
  invite(input: InviteInput): Promise<TeamChallenge>;
  change(change: AdministratorChange): Promise<TeamChallenge>;
  /** A new 72-hour link; the old one stops working. */
  resendInvite(id: string): Promise<AdministratorDetail>;
  /** The invited account is deleted (204). */
  revokeInvite(id: string): Promise<void>;
  confirmChallenge(challengeId: string, code: string): Promise<TeamConfirmResult>;
  resendChallenge(challengeId: string): Promise<TeamChallenge>;
}

/** Public: no access token. */
export interface InvitationsApi {
  validateInvitation(token: string): Promise<InvitationInfo>;
  acceptInvitation(token: string, password: string): Promise<void>;
}

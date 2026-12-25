import { z } from 'zod';

/**
 * Users › All users and the user profile. Implemented in studipod-backend under
 * /api/v1/admin/users. Reading needs users.view; changes need users.manage too.
 * Sensitive changes (reactivate, block, unblock, show contact details, approve a
 * deactivation, sign out of every device) take two calls: start (with a reason) emails the administrator a
 * 6-digit code, and confirm with that code makes the change. Changing the plan takes one
 * call with a reason and no code.
 */
const enc = encodeURIComponent;

export const USER_TABS = ['all', 'suspended', 'blocked'] as const;
export type UserTab = (typeof USER_TABS)[number];

export const USER_STATUSES = [
  'active',
  'pending',
  'suspended',
  'blocked',
  'deactivation-requested',
  'deactivated',
] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** Free or Plus. Administrators set it until billing exists; Plus lets someone create study groups. */
export const PLANS = ['free', 'plus'] as const;
export type Plan = (typeof PLANS)[number];

export const USER_ACTIONS = [
  'reactivate',
  'block',
  'unblock',
  'show-contact',
  'approve-deactivation',
  'sign-out-everywhere',
  'reset-two-step',
] as const;
export type UserAction = (typeof USER_ACTIONS)[number];

/** The filters in Filter users; null means "any". */
export type UserFilters = {
  country: string | null;
  exam: string | null;
  plan: Plan | null;
  status: UserStatus | null;
  profession: string | null;
  educationLevel: string | null;
};

export const NO_FILTERS: UserFilters = {
  country: null,
  exam: null,
  plan: null,
  status: null,
  profession: null,
  educationLevel: null,
};

export type UserListQuery = {
  tab: UserTab;
  search: string;
  filters: UserFilters;
  page: number;
};

function listQuery({ tab, search, filters, page }: UserListQuery): string {
  const params = new URLSearchParams();
  if (tab !== 'all') params.set('tab', tab);
  const term = search.trim();
  if (term) params.set('search', term);
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set('page', String(page));
  const text = params.toString();
  return text ? `?${text}` : '';
}

export const USERS_ENDPOINTS = {
  list: (query: UserListQuery) => `admin/users${listQuery(query)}`,
  filters: 'admin/users/filters',
  deactivationRequests: 'admin/users/deactivation-requests',
  user: (id: string) => `admin/users/${enc(id)}`,
  startAction: (id: string) => `admin/users/${enc(id)}/actions`,
  resendCode: (challengeId: string) => `admin/users/actions/${enc(challengeId)}/resend`,
  confirmAction: (challengeId: string) => `admin/users/actions/${enc(challengeId)}/confirm`,
  hideContact: (id: string) => `admin/users/${enc(id)}/contact`,
  declineDeactivation: (id: string) => `admin/users/${enc(id)}/deactivation-request/decline`,
  plan: (id: string) => `admin/users/${enc(id)}/plan`,
} as const;

/** Error codes the user screens branch on. */
export const USERS_ERROR_CODES = {
  notFound: 'NOT_FOUND',
  validation: 'VALIDATION_FAILED',
  actionNotAllowed: 'USER_ACTION_NOT_ALLOWED',
  deactivationBlocked: 'DEACTIVATION_BLOCKED',
  noDeactivationRequest: 'NO_DEACTIVATION_REQUEST',
  codeIncorrect: 'CODE_INCORRECT',
  codeExpired: 'CODE_EXPIRED',
  challengeExpired: 'CHALLENGE_EXPIRED',
  resendTooSoon: 'RESEND_TOO_SOON',
  accountLocked: 'ACCOUNT_LOCKED',
  twoStepNotOn: 'TWO_STEP_NOT_ON',
} as const;

/** Limits the backend applies. */
export const USERS_LIMITS = { reason: 1000, search: 200, codeLength: 6 } as const;

const iso = z.string();
const countrySchema = z.object({ code: z.string(), name: z.string() });
const statusSchema = z.enum(USER_STATUSES);
const planSchema = z.enum(PLANS);
/** Their profile photo; null (or left out by an older API) when they have none. */
const photoUrlSchema = z.string().nullable().default(null);

export const userRowSchema = z.object({
  id: z.string(),
  reference: z.string(),
  name: z.string(),
  initials: z.string(),
  photoUrl: photoUrlSchema,
  maskedEmail: z.string(),
  profession: z.string().nullable(),
  educationLevel: z.string().nullable(),
  country: countrySchema.nullable(),
  plan: planSchema,
  status: statusSchema,
  lastActiveAt: iso.nullable(),
  isOnline: z.boolean(),
});
export type UserRow = z.infer<typeof userRowSchema>;

export const userListSchema = z.object({
  items: z.array(userRowSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  counts: z.object({
    all: z.number(),
    suspended: z.number(),
    blocked: z.number(),
    deactivation: z.number(),
  }),
  stats: z.object({
    activeThisMonth: z.number(),
    pendingVerification: z.number(),
    suspended: z.number(),
  }),
});
export type UserList = z.infer<typeof userListSchema>;

const optionSchema = z.object({ value: z.string(), label: z.string() });
export type Option = z.infer<typeof optionSchema>;

export const userFilterOptionsSchema = z.object({
  countries: z.array(optionSchema),
  exams: z.array(optionSchema),
  professions: z.array(optionSchema),
  educationLevels: z.array(optionSchema),
  blockReasons: z.array(optionSchema),
});
export type UserFilterOptions = z.infer<typeof userFilterOptionsSchema>;

export const deactivationRequestSchema = z.object({
  userId: z.string(),
  reference: z.string(),
  name: z.string(),
  firstName: z.string(),
  initials: z.string(),
  photoUrl: photoUrlSchema,
  maskedEmail: z.string(),
  reason: z.string(),
  details: z.string().nullable(),
  plan: planSchema,
  requestedAt: iso,
  answerBy: iso,
  daysLeft: z.number(),
  isUrgent: z.boolean(),
  openTickets: z.array(z.string()),
});
export type DeactivationRequest = z.infer<typeof deactivationRequestSchema>;

const shownContactSchema = z.object({
  email: z.string(),
  phone: z.string().nullable(),
  until: iso,
});
export type ShownContact = z.infer<typeof shownContactSchema>;

export const ACTIVITY_KINDS = [
  'account-made',
  'email-confirmed',
  'profile-finished',
  'signed-in',
  'ticket-sent',
  'deactivation-requested',
  'deactivation-cancelled',
  'admin-action',
  'security',
] as const;

export const userProfileSchema = z.object({
  id: z.string(),
  reference: z.string(),
  firstName: z.string(),
  name: z.string(),
  initials: z.string(),
  photoUrl: photoUrlSchema,
  status: statusSchema,
  joinedAt: iso,
  lastActiveAt: iso.nullable(),
  isOnline: z.boolean(),
  plan: planSchema,
  about: z.object({
    country: countrySchema.nullable(),
    timezone: z.string().nullable(),
    languages: z.array(z.string()),
    profession: z.string().nullable(),
    educationLevel: z.string().nullable(),
    studyTimes: z.array(z.string()),
    // Settings › Location and Profile in the webapp; older servers leave them out.
    /** State or region ("Lagos"). */
    region: z.string().nullable().default(null),
    /** "About you": plain text from the candidate, shown as text only. */
    aboutYou: z.string().nullable().default(null),
    /** Usual session length in minutes. */
    sessionMinutes: z.number().int().nullable().default(null),
    partnerLevel: z.enum(['similar', 'any']).nullable().default(null),
  }),
  contact: z.object({
    maskedEmail: z.string(),
    maskedPhone: z.string().nullable(),
    shown: shownContactSchema.nullable(),
  }),
  account: z.object({
    emailConfirmedAt: iso.nullable(),
    signIn: z.array(z.enum(['password', 'google', 'apple'])),
    openSessions: z.number(),
    /** Two-step verification (an authenticator app); older servers leave it out. */
    twoStep: z
      .object({ enabled: z.boolean(), enabledAt: iso.nullable(), recoveryCodesLeft: z.number() })
      .default({ enabled: false, enabledAt: null, recoveryCodesLeft: 0 }),
    // Settings › Personal information, Connected accounts and Download your data in the
    // webapp; older servers leave them out.
    /** A new email waiting for its link (masked). */
    pendingEmailChange: z
      .object({ maskedEmail: z.string(), requestedAt: iso, expiresAt: iso })
      .nullable()
      .default(null),
    /** Google and Apple accounts connected (emails masked). */
    linkedAccounts: z
      .array(
        z.object({
          provider: z.enum(['google', 'apple']),
          maskedEmail: z.string(),
          linkedAt: iso,
          lastUsedAt: iso,
        }),
      )
      .default([]),
    /** Download your data requests, newest first. Never the file or its link. */
    dataExports: z
      .array(
        z.object({
          id: z.string(),
          status: z.enum(['preparing', 'ready', 'failed', 'expired']),
          requestedAt: iso,
          readyAt: iso.nullable(),
          expiresAt: iso.nullable(),
        }),
      )
      .default([]),
  }),
  restriction: z
    .object({
      kind: z.enum(['suspended', 'blocked']),
      at: iso.nullable(),
      reason: z.string().nullable(),
      details: z.string().nullable(),
      by: z.string().nullable(),
    })
    .nullable(),
  exams: z.array(
    z.object({
      examId: z.string(),
      name: z.string(),
      organisation: z.string().nullable(),
      month: z.string().nullable(),
      subjects: z.array(z.string()),
      days: z.array(z.string()),
      isCurrent: z.boolean(),
    }),
  ),
  activity: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(ACTIVITY_KINDS),
      at: iso,
      title: z.string(),
      detail: z.string().nullable(),
    }),
  ),
  support: z.array(
    z.object({
      id: z.string(),
      reference: z.string(),
      subject: z.string(),
      topic: z.string(),
      status: z.string(),
      createdAt: iso,
    }),
  ),
});
export type UserProfile = z.infer<typeof userProfileSchema>;

export const challengeSchema = z.object({
  challengeId: z.string(),
  maskedEmail: z.string(),
  codeExpiresAt: iso,
  resendAvailableAt: iso,
});
export type ActionChallenge = z.infer<typeof challengeSchema>;

export const codeResentSchema = z.object({ codeExpiresAt: iso, resendAvailableAt: iso });
export type CodeResent = z.infer<typeof codeResentSchema>;

export const actionResultSchema = z.object({
  action: z.enum(USER_ACTIONS),
  userId: z.string(),
  contact: shownContactSchema.optional(),
  eraseAt: iso.optional(),
  /** Sign out everywhere: how many devices were signed out. */
  sessionsEnded: z.number().optional(),
});
export type ActionResult = z.infer<typeof actionResultSchema>;

export const planChangeSchema = z.object({
  userId: z.string(),
  plan: planSchema,
  /** When an administrator last changed it; null if never. */
  planUpdatedAt: iso.nullable(),
});
export type PlanChange = z.infer<typeof planChangeSchema>;

export type ChangePlanInput = {
  plan: Plan;
  /** Recorded in the audit log. */
  reason: string;
};

export type StartActionInput = {
  action: UserAction;
  /** Block reason category (block only). */
  category?: string;
  /** The reason, or the details when blocking. Recorded in the audit log. */
  reason: string;
};

export interface UsersApi {
  listUsers(query: UserListQuery): Promise<UserList>;
  filterOptions(): Promise<UserFilterOptions>;
  deactivationRequests(): Promise<DeactivationRequest[]>;
  getUser(id: string): Promise<UserProfile>;
  startAction(userId: string, input: StartActionInput): Promise<ActionChallenge>;
  resendCode(challengeId: string): Promise<CodeResent>;
  confirmAction(challengeId: string, code: string): Promise<ActionResult>;
  hideContact(userId: string): Promise<void>;
  declineDeactivation(userId: string, message: string): Promise<void>;
  /** Free or Plus, with a reason (audited). No emailed code. */
  changePlan(userId: string, input: ChangePlanInput): Promise<PlanChange>;
}

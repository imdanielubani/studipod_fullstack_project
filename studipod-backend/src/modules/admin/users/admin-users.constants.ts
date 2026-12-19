// Users › All users in the admin dashboard: rules, reason lists and audit event names.

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;

export const ADMIN_USERS_RULES = {
  /** Rows per page, as designed. */
  pageSize: 8,
  /** "Online now": a session used in the last 20 minutes (as on the dashboard). */
  onlineWindowMs: 20 * MINUTE_MS,
  /** Contact details stay visible to the administrator this long. */
  contactRevealMs: 10 * MINUTE_MS,
  /** The emailed code: 6 digits, 10 minutes, 5 tries, resend after 45 seconds. */
  codeLength: 6,
  codeTtlMs: 10 * MINUTE_MS,
  resendCooldownMs: 45 * SECOND_MS,
  maxCodeAttempts: 5,
  maxResends: 5,
  challengeTtlMs: 30 * MINUTE_MS,
  reasonMaxLength: 1000,
  searchMaxLength: 200,
  /** Recent activity on a profile. */
  activityLimit: 20,
  supportLimit: 50,
  /** Download your data requests on a profile. */
  dataExportLimit: 10,
} as const;

/** "Reason category" when blocking. Labels are shown in the dashboard and the audit log. */
export const BLOCK_REASONS = [
  'scam-or-fraud',
  'harassment',
  'hate-or-abuse',
  'sexual-content',
  'spam',
  'fake-account',
  'other',
] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];

export const BLOCK_REASON_LABELS: Record<BlockReason, string> = {
  'scam-or-fraud': 'Scam or fraud',
  harassment: 'Harassment',
  'hate-or-abuse': 'Hate or abuse',
  'sexual-content': 'Sexual content',
  spam: 'Spam',
  'fake-account': 'Fake account or impersonation',
  other: 'Something else',
};

export const isBlockReason = (value: string): value is BlockReason =>
  (BLOCK_REASONS as readonly string[]).includes(value);

/** The account statuses the list shows and filters by. */
export const USER_LIST_STATUSES = [
  'active',
  'pending',
  'suspended',
  'blocked',
  'deactivation-requested',
  'deactivated',
] as const;
export type UserListStatus = (typeof USER_LIST_STATUSES)[number];

export const USER_TABS = ['all', 'suspended', 'blocked'] as const;
export type UserTab = (typeof USER_TABS)[number];

export { PLANS, type PlanValue as Plan } from '../../users/account-plan';

/** Sensitive changes that need a reason and the emailed code. */
export const USER_ACTIONS = [
  'reactivate',
  'block',
  'unblock',
  'show-contact',
  'approve-deactivation',
  'sign-out-everywhere',
  'reset-two-step',
] as const;
export type UserActionKind = (typeof USER_ACTIONS)[number];

/** Audit log events. Each carries `metadata.userId`, so a profile can list them. */
export const ADMIN_USERS_AUDIT = {
  codeSent: 'admin.users.code_sent',
  codeFailed: 'admin.users.code_failed',
  reactivated: 'admin.users.reactivated',
  blocked: 'admin.users.blocked',
  unblocked: 'admin.users.unblocked',
  contactShown: 'admin.users.contact_shown',
  deactivationApproved: 'admin.users.deactivation_approved',
  deactivationDeclined: 'admin.users.deactivation_declined',
  planChanged: 'admin.users.plan_changed',
  signedOutEverywhere: 'admin.users.signed_out_everywhere',
  twoStepReset: 'admin.users.two_step_reset',
} as const;

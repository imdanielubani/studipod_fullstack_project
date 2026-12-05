// Account deactivation: shared by the webapp gateway (candidates ask) and the admin
// dashboard (administrators approve or decline). Reasons match the webapp's
// Settings › Delete account form.

const DAY_MS = 24 * 60 * 60 * 1000;

export const DEACTIVATION_RULES = {
  /** Every request gets an answer within this many days. */
  answerWithinDays: 30,
  /** After approval the account is closed; it is erased this many days later. */
  eraseAfterDays: 30,
  /** "Answer by" turns amber at this many days left. */
  urgentFromDaysLeft: 14,
  detailsMaxLength: 1000,
  messageMaxLength: 1000,
} as const;

/** Audit events written by the candidate. Each carries `metadata.userId`. */
export const DEACTIVATION_AUDIT = {
  requested: 'candidate.account.deactivation_requested',
  cancelled: 'candidate.account.deactivation_cancelled',
} as const;

export const DEACTIVATION_REASONS = [
  'passed-exam',
  'not-useful',
  'privacy',
  'taking-a-break',
  'other',
] as const;
export type DeactivationReason = (typeof DEACTIVATION_REASONS)[number];

/** How the admin dashboard words each reason ("Why they’re leaving"). */
export const DEACTIVATION_REASON_LABELS: Record<DeactivationReason, string> = {
  'passed-exam': 'I passed my exam',
  'not-useful': 'Not useful for me',
  privacy: 'Privacy concerns',
  'taking-a-break': 'Taking a break',
  other: 'Something else',
};

export const isDeactivationReason = (value: string): value is DeactivationReason =>
  (DEACTIVATION_REASONS as readonly string[]).includes(value);

export const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * DAY_MS);

/** Whole days from now until `due`, never below zero. */
export function daysLeft(due: Date, now: Date): number {
  return Math.max(0, Math.ceil((due.getTime() - now.getTime()) / DAY_MS));
}

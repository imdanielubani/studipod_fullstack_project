// Moderation: candidate reports grouped into cases, decisions, appeals and private-message
// access. Wire values are camelCase; the database uses the Prisma enums.

export const REPORT_REASONS = [
  'harassment',
  'offensive',
  'spam',
  'fake',
  'noShow',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Reasons offered when reporting messages (a subset of the person reasons). */
export const MESSAGE_REPORT_REASONS = ['spam', 'harassment', 'offensive', 'other'] as const;
export type MessageReportReason = (typeof MESSAGE_REPORT_REASONS)[number];

export const REASON_TO_DB = {
  harassment: 'HARASSMENT',
  offensive: 'OFFENSIVE',
  spam: 'SPAM',
  fake: 'FAKE',
  noShow: 'NO_SHOW',
  other: 'OTHER',
} as const satisfies Record<ReportReason, string>;
export type DbReportReason = (typeof REASON_TO_DB)[ReportReason];

/**
 * A case's reason: a report reason, or `blocked` when only blocks brought it in (a candidate
 * blocked the person). A report joining a `blocked` case gives it the report's reason.
 * Decisions always use a report reason.
 */
export const CASE_REASONS = [...REPORT_REASONS, 'blocked'] as const;
export type CaseReason = (typeof CASE_REASONS)[number];

export const CASE_REASON_TO_DB = {
  ...REASON_TO_DB,
  blocked: 'BLOCKED',
} as const satisfies Record<CaseReason, string>;

/** Where in the webapp a candidate blocked someone (the user_blocks sources). */
export const BLOCK_SOURCES = ['partners', 'discover', 'profile', 'messages', 'requests'] as const;
export type BlockSource = (typeof BLOCK_SOURCES)[number];

export const BLOCK_SOURCE_TO_DB = {
  partners: 'PARTNERS',
  discover: 'DISCOVER',
  profile: 'PROFILE',
  messages: 'MESSAGES',
  requests: 'REQUESTS',
} as const satisfies Record<BlockSource, string>;

/**
 * What the block happened in, when there was something: a one-to-one conversation, a message
 * request they deleted, or a study group's chat.
 */
export const BLOCK_CONTEXTS = ['conversation', 'messageRequest', 'groupChat'] as const;
export type BlockContext = (typeof BLOCK_CONTEXTS)[number];

export const SEVERITIES = ['high', 'medium', 'low'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const CASE_KINDS = ['messages', 'user'] as const;
export type CaseKind = (typeof CASE_KINDS)[number];

export const CASE_STATUSES = [
  'submitted',
  'underReview',
  'escalated',
  'decided',
  'closed',
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const DECISION_KINDS = ['dismiss', 'warn', 'restrict', 'suspend', 'block'] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];
/** Decisions the person is told about (and can appeal). */
export type NoticeKind = Exclude<DecisionKind, 'dismiss'>;

export const RESTRICT_DAYS = [1, 3, 7, 14, 30] as const;

export const APPEAL_STATUSES = ['waiting', 'kept', 'changed'] as const;
export type AppealStatus = (typeof APPEAL_STATUSES)[number];

export const TIMELINE_KINDS = [
  'submitted',
  'reportAdded',
  'assigned',
  'escalated',
  'sentBack',
  'accessOpened',
  'accessEnded',
  'decided',
  'closed',
  'appealed',
  'appealAnswered',
  'blockAdded',
  'repeatedBlocks',
] as const;
export type TimelineKind = (typeof TIMELINE_KINDS)[number];

/**
 * `groups`: messages reported from a study group's chat. `sessions`: "Report a problem" on
 * the session feedback screen.
 */
export const REPORT_SOURCES = ['partners', 'messages', 'groups', 'admin', 'sessions'] as const;
export type ReportSource = (typeof REPORT_SOURCES)[number];

/** Upper-snake database value to camelCase ("UNDER_REVIEW" -> "underReview"). */
export function fromDbEnum<T extends string>(value: string): T {
  return value
    .toLowerCase()
    .replace(/_([a-z])/g, (_all, letter: string) => letter.toUpperCase()) as T;
}

/** camelCase to the database value ("underReview" -> "UNDER_REVIEW"). */
export function toDbEnum(value: string): string {
  return value.replace(/([A-Z])/g, '_$1').toUpperCase();
}

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export const MODERATION_RULES = {
  /** Hours from a report to when the case is due, by severity. */
  dueHours: { high: 4, medium: 24, low: 48 } as const satisfies Record<Severity, number>,
  /** Hours from a block to when a case only blocks brought in is due: after low reports. */
  blockDueHours: 72,
  /**
   * Repeated blocks: this many different people blocking the person within `repeatedBlockDays`
   * (blocks not yet reviewed in a decided or closed case) raise the case to high.
   */
  repeatedBlockPeople: 3,
  repeatedBlockDays: 30,
  hourMs: HOUR_MS,
  dayMs: DAY_MS,
  appealDays: 14,
  appealTokenDays: 14,
  accessMinutes: 30,
  /** Reported messages one report can point at. */
  maxReportedMessages: 20,
  reportDetailsMax: 500,
  noteMin: 5,
  noteMax: 1000,
  reasonMax: 500,
  appealMin: 10,
  appealMax: 1000,
  /** Notices and report updates shown to the candidate. */
  noticeDays: 90,
  reportUpdateDays: 30,
  /** Blocks › "Blocked by several people". */
  severalBlocks: 3,
  codeLength: 6,
  codeTtlMs: 10 * 60_000,
  resendCooldownMs: 60_000,
  maxResends: 3,
  maxCodeAttempts: 5,
  challengeTtlMs: 30 * 60_000,
  searchMaxLength: 100,
  defaultPageSize: 20,
  maxPageSize: 100,
  userRecent: 20,
} as const;

export const MODERATION_ERROR_CODES = {
  notFound: 'moderation.not_found',
  invalidState: 'moderation.invalid_state',
  notAllowed: 'moderation.not_allowed',
  alreadyDecided: 'moderation.already_decided',
  accessRequired: 'moderation.access_required',
  appealClosed: 'moderation.appeal_closed',
  alreadyAppealed: 'moderation.already_appealed',
  invalidToken: 'moderation.invalid_token',
} as const;

export const MODERATION_AUDIT = {
  assigned: 'admin.moderation.assigned',
  escalated: 'admin.moderation.escalated',
  sentBack: 'admin.moderation.sent_back',
  decided: 'admin.moderation.decided',
  closed: 'admin.moderation.closed',
  codeSent: 'admin.moderation.code_sent',
  codeFailed: 'admin.moderation.code_failed',
  accessOpened: 'admin.moderation.messages_opened',
  accessEnded: 'admin.moderation.messages_closed',
  appealAnswered: 'admin.moderation.appeal_answered',
  reportOpened: 'admin.moderation.report_opened',
} as const;

/** "RPT-2059". */
export const caseNumber = (number: number): string => `RPT-${number}`;
/** "APL-101". */
export const appealNumber = (number: number): string => `APL-${number}`;

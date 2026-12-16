import { z } from 'zod';

/**
 * Moderation › Queue (with each case, its private messages, decisions and escalation),
 * Blocks, and History (decisions and appeals), plus the Moderation tab on a user's
 * profile. Implemented in studipod-backend under /api/v1/admin/moderation and
 * /api/v1/admin/users/:id/moderation. Reading needs moderation.view; changes need
 * moderation.manage; opening private messages needs moderation.messages. People who
 * report or block are never named on a case, only counted.
 */
const enc = encodeURIComponent;

export const CASE_KINDS = ['messages', 'user'] as const;

/** Where a report was made. `groups`: messages reported from a study group's chat. */
/** Where a report was made; 'sessions' is the session feedback screen. */
export const REPORT_SOURCES = ['partners', 'messages', 'groups', 'sessions', 'admin'] as const;
export type ReportSource = (typeof REPORT_SOURCES)[number];
export type CaseKind = (typeof CASE_KINDS)[number];

/** Where in the webapp a candidate blocked someone. */
export const BLOCK_SOURCES = ['partners', 'discover', 'profile', 'messages', 'requests'] as const;
export type BlockSource = (typeof BLOCK_SOURCES)[number];

/** What a block happened in, when there was something. */
export const BLOCK_CONTEXTS = ['conversation', 'messageRequest', 'groupChat'] as const;
export type BlockContext = (typeof BLOCK_CONTEXTS)[number];

/**
 * Repeated blocks: this many different people blocking someone within this many days raise
 * their case to high (the backend applies the same rule).
 */
export const REPEATED_BLOCKS = { people: 3, days: 30 } as const;

export const SEVERITIES = ['high', 'medium', 'low'] as const;
export type Severity = (typeof SEVERITIES)[number];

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

export const REASON_CATEGORIES = [
  'harassment',
  'offensive',
  'spam',
  'fake',
  'noShow',
  'other',
] as const;
export type ReasonCategory = (typeof REASON_CATEGORIES)[number];

/** Severity follows the reason (the backend applies the same table). */
export const SEVERITY_OF_REASON: Record<ReasonCategory, Severity> = {
  harassment: 'high',
  offensive: 'medium',
  fake: 'medium',
  other: 'medium',
  spam: 'low',
  noShow: 'low',
};

/** How long a messaging restriction lasts, in days. */
export const RESTRICT_DAYS = [1, 3, 7, 14, 30] as const;
export type RestrictDays = (typeof RESTRICT_DAYS)[number];

export const QUEUE_TABS = ['all', 'users', 'messages'] as const;
export type QueueTab = (typeof QUEUE_TABS)[number];

export const BLOCK_TABS = ['several', 'all'] as const;
export type BlockTab = (typeof BLOCK_TABS)[number];

export const APPEAL_FILTERS = ['waiting', 'answered', 'all'] as const;
export type AppealFilter = (typeof APPEAL_FILTERS)[number];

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
export type CaseTimelineKind = (typeof TIMELINE_KINDS)[number];

export const QUEUE_PAGE_SIZE = 20;
export const BLOCKS_PAGE_SIZE = 8;
export const HISTORY_PAGE_SIZE = 8;

/** Text limits the backend applies too. */
export const MODERATION_LIMITS = {
  reasonMin: 5,
  reason: 500,
  note: 1000,
  search: 200,
  codeLength: 6,
} as const;

/** Error codes the moderation screens branch on; code errors reuse the users ones. */
export const MODERATION_ERROR_CODES = {
  notFound: 'moderation.not_found',
  alreadyDecided: 'moderation.already_decided',
  invalidState: 'moderation.invalid_state',
  notAllowed: 'moderation.not_allowed',
  accessRequired: 'moderation.access_required',
  genericNotFound: 'NOT_FOUND',
  codeIncorrect: 'CODE_INCORRECT',
  codeExpired: 'CODE_EXPIRED',
  challengeExpired: 'CHALLENGE_EXPIRED',
  resendTooSoon: 'RESEND_TOO_SOON',
  accountLocked: 'ACCOUNT_LOCKED',
} as const;

/** "Anyone", "me", "none" or an administrator's id. */
export type HandledBy = 'anyone' | 'me' | 'none' | (string & {});

export type CaseListQuery = {
  tab: QueueTab;
  handledBy: HandledBy;
  status: 'open' | 'closed';
  search: string;
  page: number;
};

export type BlockListQuery = { tab: BlockTab; search: string; page: number };
export type DecisionListQuery = { kind: DecisionKind | null; search: string; page: number };
export type AppealListQuery = { status: AppealFilter; search: string; page: number };

function withPaging(params: URLSearchParams, search: string, page: number, pageSize: number) {
  const term = search.trim();
  if (term) params.set('q', term);
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  return params.toString();
}

const BASE = 'admin/moderation';

export const MODERATION_ENDPOINTS = {
  summary: `${BASE}/summary`,
  cases: (query: CaseListQuery) =>
    `${BASE}/cases?${withPaging(
      new URLSearchParams({ tab: query.tab, handledBy: query.handledBy, status: query.status }),
      query.search,
      query.page,
      QUEUE_PAGE_SIZE,
    )}`,
  assignees: `${BASE}/assignees`,
  case: (id: string) => `${BASE}/cases/${enc(id)}`,
  assign: (id: string) => `${BASE}/cases/${enc(id)}/assign`,
  escalate: (id: string) => `${BASE}/cases/${enc(id)}/escalate`,
  sendBack: (id: string) => `${BASE}/cases/${enc(id)}/send-back`,
  decide: (id: string) => `${BASE}/cases/${enc(id)}/decision`,
  close: (id: string) => `${BASE}/cases/${enc(id)}/close`,
  confirm: (challengeId: string) => `${BASE}/challenges/${enc(challengeId)}/confirm`,
  resend: (challengeId: string) => `${BASE}/challenges/${enc(challengeId)}/resend`,
  messageAccess: (id: string) => `${BASE}/cases/${enc(id)}/message-access`,
  messages: (id: string) => `${BASE}/cases/${enc(id)}/messages`,
  blocksSummary: `${BASE}/blocks/summary`,
  blocks: (query: BlockListQuery) =>
    `${BASE}/blocks?${withPaging(
      new URLSearchParams({ tab: query.tab }),
      query.search,
      query.page,
      BLOCKS_PAGE_SIZE,
    )}`,
  reportFromBlock: `${BASE}/blocks/report`,
  historySummary: `${BASE}/history/summary`,
  decisions: (query: DecisionListQuery) =>
    `${BASE}/history/decisions?${withPaging(
      new URLSearchParams(query.kind ? { kind: query.kind } : {}),
      query.search,
      query.page,
      HISTORY_PAGE_SIZE,
    )}`,
  appeals: (query: AppealListQuery) =>
    `${BASE}/history/appeals?${withPaging(
      new URLSearchParams({ status: query.status }),
      query.search,
      query.page,
      HISTORY_PAGE_SIZE,
    )}`,
  answerAppeal: (id: string) => `${BASE}/history/appeals/${enc(id)}/answer`,
  userModeration: (id: string) => `admin/users/${enc(id)}/moderation`,
} as const;

const iso = z.string();
const int = z.number().int();

export const adminRefSchema = z.object({ id: z.string(), fullName: z.string() });
export type AdminRef = z.infer<typeof adminRefSchema>;

/** A candidate named in a payload, such as the sender of a reported message. */
export const candidateRefSchema = z.object({ id: z.string(), fullName: z.string() });

export const PERSON_STATUSES = [
  'active',
  'pending',
  'suspended',
  'blocked',
  'deactivated',
  'deactivation-requested',
] as const;
export type PersonStatus = (typeof PERSON_STATUSES)[number];

export const adminPersonSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  email: z.string(),
  avatarUrl: z.string().nullable().default(null),
  /** "usr_" and the last 8 hex digits of the id, as on the Users pages. Search accepts it. */
  shortId: z.string(),
  status: z.enum(PERSON_STATUSES),
});
export type ModerationPerson = z.infer<typeof adminPersonSchema>;

const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), page: int, pageSize: int, total: int });

export const caseRowSchema = z.object({
  id: z.string(),
  number: z.string(),
  kind: z.enum(CASE_KINDS),
  reason: z.string(),
  severity: z.enum(SEVERITIES),
  subject: adminPersonSchema,
  where: z.enum(['privateMessages', 'profile']),
  assignee: adminRefSchema.nullable(),
  status: z.enum(CASE_STATUSES),
  dueAt: iso,
  isOverdue: z.boolean(),
  createdAt: iso,
  reportsCount: int,
  /** Blocks by candidates filed on the case, unblocked ones too. Never who. */
  blocksCount: int.default(0),
  /** Several different people blocked them within the window: raised to high. */
  repeatedBlocks: z.boolean().default(false),
});
export type CaseRow = z.infer<typeof caseRowSchema>;

export const decisionSchema = z.object({
  id: z.string(),
  kind: z.enum(DECISION_KINDS),
  reasonCategory: z.enum(REASON_CATEGORIES),
  note: z.string(),
  days: int.nullable(),
  endsAt: iso.nullable(),
  /** Null only when that administrator's account was deleted. */
  decidedBy: adminRefSchema.nullable(),
  createdAt: iso,
  appealBy: iso,
  appeal: z
    .object({ id: z.string(), number: z.string(), status: z.enum(APPEAL_STATUSES), createdAt: iso })
    .nullable(),
  reversedAt: iso.nullable(),
});
export type Decision = z.infer<typeof decisionSchema>;

const timelineEntrySchema = z.object({
  kind: z.enum(TIMELINE_KINDS),
  at: iso,
  actor: z.object({
    type: z.enum(['candidate', 'admin', 'system']),
    id: z.string().nullable(),
    fullName: z.string().nullable(),
  }),
  note: z.string().nullable(),
});
export type CaseTimelineEntry = z.infer<typeof timelineEntrySchema>;

export const caseBlockSchema = z.object({
  id: z.string(),
  source: z.enum(BLOCK_SOURCES),
  context: z.enum(BLOCK_CONTEXTS).nullable(),
  /** The study group whose chat it happened in. */
  group: z.object({ id: z.string(), name: z.string() }).nullable().default(null),
  /** Sent with a report ("Also block"); the report is the alert. */
  withReport: z.boolean(),
  createdAt: iso,
  /** They unblocked since; the entry stays. */
  unblockedAt: iso.nullable(),
});
export type CaseBlock = z.infer<typeof caseBlockSchema>;

export const caseDetailSchema = caseRowSchema.extend({
  /** Candidates who reported it. Reports opened by an administrator count only in reportsCount. */
  reportersCount: int,
  /** Different people who blocked them on this case. Never who. */
  blockersCount: int.default(0),
  blocks: z.array(caseBlockSchema).default([]),
  /** When repeated blocks raised the case. */
  repeatedBlocksAt: iso.nullable().default(null),
  reports: z.array(
    z.object({
      id: z.string(),
      reason: z.string(),
      details: z.string().nullable(),
      source: z.enum(REPORT_SOURCES),
      createdAt: iso,
      /** The study group a message report came from. Null for anything else. */
      group: z.object({ id: z.string(), name: z.string() }).nullable().default(null),
    }),
  ),
  subjectStats: z.object({
    earlierReports: int,
    /** Completed sessions. */
    sessions: int,
    blockedBy: int,
    lastActiveAt: iso.nullable(),
    /** Sessions in the last 7 days that weren't cancelled. */
    sessionsThisWeek: int,
    /** Whether the reported person blocked one of the people who reported them. */
    hasBlocked: z.boolean(),
  }),
  evidence: z.object({
    messages: z.object({ count: int, conversations: int, from: iso, to: iso }).nullable(),
    /** The last 10 other reports about them. */
    earlierCases: z.array(
      z.object({
        id: z.string(),
        number: z.string(),
        reason: z.string(),
        outcome: z.enum(['dismissed', 'warn', 'restrict', 'suspend', 'block']).nullable(),
        closedAt: iso.nullable(),
        closedBy: adminRefSchema.nullable(),
      }),
    ),
  }),
  escalation: z
    .object({
      reason: z.string(),
      at: iso,
      /** Null only when that administrator's account was deleted. */
      by: adminRefSchema.nullable(),
      sentBack: z.object({ advice: z.string(), at: iso, by: adminRefSchema.nullable() }).nullable(),
    })
    .nullable(),
  decision: decisionSchema.nullable(),
  access: z.object({ expiresAt: iso }).nullable(),
  timeline: z.array(timelineEntrySchema),
  can: z.object({ manage: z.boolean(), decide: z.boolean(), readMessages: z.boolean() }),
});
export type CaseDetail = z.infer<typeof caseDetailSchema>;

export const summarySchema = z.object({
  open: int,
  assignedToMe: int,
  notAssigned: int,
  overdue: int,
  appealsWaiting: int,
});
export type ModerationSummary = z.infer<typeof summarySchema>;

export const casePageSchema = pageOf(caseRowSchema).extend({
  counts: z.object({ all: int, users: int, messages: int }),
});
export type CasePage = z.infer<typeof casePageSchema>;

export const assigneesSchema = z.array(adminRefSchema);

export const challengeSchema = z.object({
  challengeId: z.string(),
  maskedEmail: z.string(),
  codeExpiresAt: iso,
  resendAvailableAt: iso,
});
export type ModerationChallenge = z.infer<typeof challengeSchema>;

/** A decision saves at once (dismiss, warn) or asks for the emailed code first. */
export const decisionResultSchema = z.union([
  z.object({ challenge: challengeSchema }),
  caseDetailSchema,
]);
export type DecisionResult = z.infer<typeof decisionResultSchema>;

export const confirmResultSchema = z.union([
  z.object({ case: caseDetailSchema }),
  z.object({ access: z.object({ expiresAt: iso }) }),
]);
export type ConfirmResult = z.infer<typeof confirmResultSchema>;

export const accessRequestSchema = z.object({ challenge: challengeSchema });

/** A reported message's file: `url` is a short-lived signed link (null when storage is off). */
export const reportedFileSchema = z.object({
  kind: z.enum(['image', 'pdf']),
  name: z.string(),
  contentType: z.string(),
  sizeBytes: int,
  width: int.nullable(),
  height: int.nullable(),
  url: z.string().nullable(),
  /** The same file as a download, saved under its name. Expires with `url`. */
  downloadUrl: z.string().nullable().default(null),
  urlExpiresAt: iso.nullable(),
});
export type ReportedFile = z.infer<typeof reportedFileSchema>;

export const caseMessagesSchema = z.object({
  expiresAt: iso,
  messages: z.array(
    z.object({
      id: z.string(),
      /** The candidate who sent it. */
      from: candidateRefSchema,
      /** The current text, kept when the sender deleted it for everyone. Null when removed. */
      text: z.string().nullable(),
      at: iso,
      conversationId: z.string(),
      /** When the sender last edited it. */
      editedAt: iso.nullable().default(null),
      /** When the sender deleted it for everyone (the reporter no longer sees it). */
      deletedBySenderAt: iso.nullable().default(null),
      /** What it said before each edit, oldest first. */
      earlierVersions: z.array(z.object({ text: z.string(), replacedAt: iso })).default([]),
      /** Its photo or PDF. Null without one, or when StudiPod removed the message. */
      attachment: reportedFileSchema.nullable().default(null),
    }),
  ),
});
export type CaseMessages = z.infer<typeof caseMessagesSchema>;

export const blocksSummarySchema = z.object({ total: int, last7Days: int, blockedBy3OrMore: int });
export type BlocksSummary = z.infer<typeof blocksSummarySchema>;

export const severalRowSchema = z.object({
  person: adminPersonSchema,
  blockedBy: int,
  last30Days: int,
  reports: z.object({ open: int, closed: int }),
  latestBlockAt: iso,
  openCaseId: z.string().nullable(),
});
export type SeveralBlocksRow = z.infer<typeof severalRowSchema>;

export const blockRowSchema = z.object({
  blocker: adminPersonSchema,
  blocked: adminPersonSchema,
  source: z.string(),
  createdAt: iso,
  openCaseId: z.string().nullable(),
});
export type BlockRow = z.infer<typeof blockRowSchema>;

export const severalPageSchema = pageOf(severalRowSchema);
export type SeveralBlocksPage = z.infer<typeof severalPageSchema>;
export const blockPageSchema = pageOf(blockRowSchema);
export type BlockPage = z.infer<typeof blockPageSchema>;

export const historySummarySchema = z.object({
  decisions: int,
  last7Days: int,
  /** Share from 0 to 1. */
  changedOnAppealRate: z.number(),
  appealsWaiting: int,
});
export type HistorySummary = z.infer<typeof historySummarySchema>;

const caseRefSchema = z.object({ id: z.string(), number: z.string() });

export const decisionRowSchema = decisionSchema.extend({
  case: caseRefSchema,
  person: adminPersonSchema,
});
export type DecisionRow = z.infer<typeof decisionRowSchema>;
export const decisionPageSchema = pageOf(decisionRowSchema);
export type DecisionPage = z.infer<typeof decisionPageSchema>;

export const appealRowSchema = z.object({
  id: z.string(),
  number: z.string(),
  createdAt: iso,
  person: adminPersonSchema,
  decision: decisionSchema,
  case: caseRefSchema,
  message: z.string(),
  status: z.enum(APPEAL_STATUSES),
  answeredBy: adminRefSchema.nullable(),
  answerNote: z.string().nullable(),
  answeredAt: iso.nullable(),
  canAnswer: z.boolean(),
});
export type AppealRow = z.infer<typeof appealRowSchema>;
export const appealPageSchema = pageOf(appealRowSchema);
export type AppealPage = z.infer<typeof appealPageSchema>;

export const userModerationSchema = z.object({
  cases: z.array(caseRowSchema),
  decisions: z.array(decisionSchema),
  restriction: z.object({ until: iso }).nullable(),
  blocksAgainst: int,
  reportsSent: int,
});
export type UserModeration = z.infer<typeof userModerationSchema>;

export type DecisionInput = {
  kind: DecisionKind;
  reasonCategory: ReasonCategory;
  note: string;
  days?: RestrictDays;
};
export type ReportFromBlockInput = {
  userId: string;
  reasonCategory: ReasonCategory;
  details: string;
};
export type AppealAnswer = { outcome: 'keep' | 'change'; note: string };

export interface ModerationApi {
  getSummary(): Promise<ModerationSummary>;
  listCases(query: CaseListQuery): Promise<CasePage>;
  listAssignees(): Promise<AdminRef[]>;
  getCase(id: string): Promise<CaseDetail>;
  assign(id: string, administratorId: string): Promise<CaseDetail>;
  escalate(id: string, reason: string): Promise<CaseDetail>;
  sendBack(id: string, advice: string): Promise<CaseDetail>;
  decide(id: string, input: DecisionInput): Promise<DecisionResult>;
  close(id: string): Promise<CaseDetail>;
  confirmChallenge(challengeId: string, code: string): Promise<ConfirmResult>;
  resendChallenge(challengeId: string): Promise<ModerationChallenge>;
  requestMessageAccess(id: string, reason: string): Promise<{ challenge: ModerationChallenge }>;
  getMessages(id: string): Promise<CaseMessages>;
  endMessageAccess(id: string): Promise<void>;
  getBlocksSummary(): Promise<BlocksSummary>;
  listSeveralBlocks(query: BlockListQuery): Promise<SeveralBlocksPage>;
  listBlocks(query: BlockListQuery): Promise<BlockPage>;
  reportFromBlock(input: ReportFromBlockInput): Promise<CaseRow>;
  getHistorySummary(): Promise<HistorySummary>;
  listDecisions(query: DecisionListQuery): Promise<DecisionPage>;
  listAppeals(query: AppealListQuery): Promise<AppealPage>;
  answerAppeal(id: string, answer: AppealAnswer): Promise<AppealRow>;
  getUserModeration(userId: string): Promise<UserModeration>;
}

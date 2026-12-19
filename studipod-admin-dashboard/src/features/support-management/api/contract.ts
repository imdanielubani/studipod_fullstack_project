import { z } from 'zod';

/**
 * Sidebar › Support. Implemented in studipod-backend under /api/v1/admin/support.
 * Reading needs tickets.view; replying, internal notes and status, priority or category
 * changes need tickets.reply; assigning needs tickets.assign. Without them the API answers
 * 403 FORBIDDEN with meta.required.
 */
const enc = encodeURIComponent;

/** open = waiting for support; awaiting-candidate = "Pending on candidate" (support replied). */
export const TICKET_STATUSES = ['open', 'awaiting-candidate', 'resolved', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** The status tabs: every ticket, or one status. */
export const TICKET_FILTERS = ['all', ...TICKET_STATUSES] as const;
export type TicketFilter = (typeof TICKET_FILTERS)[number];

/** First-reply targets: 1 h, 4 h, 8 h and 24 h. */
export const TICKET_PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

/** Shown as "Category". */
export const TICKET_TOPICS = [
  'video',
  'sessions',
  'partners',
  'billing',
  'account',
  'messages',
  'exams',
  'other',
] as const;
export type TicketTopic = (typeof TICKET_TOPICS)[number];

export const CANDIDATE_STATUSES = [
  'active',
  'pending',
  'suspended',
  'blocked',
  'deactivated',
  'deactivation-requested',
] as const;
export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];

export const THREAD_KINDS = ['candidate', 'agent', 'note'] as const;
export type ThreadKind = (typeof THREAD_KINDS)[number];

export const HISTORY_KINDS = [
  'created',
  'assigned',
  'unassigned',
  'status',
  'priority',
  'topic',
  'replied',
  'note',
  'candidate-replied',
  'reopened',
  'closed-by-candidate',
] as const;
export type HistoryKind = (typeof HISTORY_KINDS)[number];

/** Limits the backend applies. */
export const SUPPORT_LIMITS = { message: 5000, search: 100 } as const;

/** Error codes the support screens branch on. */
export const SUPPORT_ERROR_CODES = {
  notFound: 'NOT_FOUND',
  validation: 'VALIDATION_FAILED',
  forbidden: 'FORBIDDEN',
  invalidAssignee: 'admin_support.invalid_assignee',
} as const;

/** "me", "unassigned" or an administrator id. */
export type TicketAssigneeFilter = string;

export type TicketListQuery = {
  status: TicketFilter;
  search: string;
  priority: TicketPriority | null;
  topic: TicketTopic | null;
  assignee: TicketAssigneeFilter | null;
  /** Created on or after this day (YYYY-MM-DD, UTC). */
  from: string | null;
  /** Created on or before this day (YYYY-MM-DD, UTC). */
  to: string | null;
  page: number;
};

export const DEFAULT_TICKET_QUERY: TicketListQuery = {
  status: 'all',
  search: '',
  priority: null,
  topic: null,
  assignee: null,
  from: null,
  to: null,
  page: 1,
};

function listQuery(query: TicketListQuery): string {
  const params = new URLSearchParams();
  const term = query.search.trim().slice(0, SUPPORT_LIMITS.search);
  if (query.status !== 'all') params.set('status', query.status);
  if (query.priority) params.set('priority', query.priority);
  if (query.topic) params.set('topic', query.topic);
  if (query.assignee) params.set('assignee', query.assignee);
  if (term) params.set('search', term);
  if (query.from) params.set('from', query.from);
  if (query.to) params.set('to', query.to);
  if (query.page > 1) params.set('page', String(query.page));
  const text = params.toString();
  return text ? `?${text}` : '';
}

export const SUPPORT_ENDPOINTS = {
  list: (query: TicketListQuery) => `admin/support/tickets${listQuery(query)}`,
  ticket: (id: string) => `admin/support/tickets/${enc(id)}`,
  screenshot: (id: string, messageId: string) =>
    `admin/support/tickets/${enc(id)}/messages/${enc(messageId)}/screenshot`,
  replies: (id: string) => `admin/support/tickets/${enc(id)}/replies`,
  notes: (id: string) => `admin/support/tickets/${enc(id)}/notes`,
  assign: (id: string) => `admin/support/tickets/${enc(id)}/assign`,
  agents: 'admin/support/agents',
  summary: 'admin/support/summary',
} as const;

const iso = z.string();
const count = z.number().int().min(0);

export const supportPersonSchema = z.object({
  id: z.string(),
  /** Full name. */
  name: z.string(),
  photoUrl: z.string().nullable(),
});
export type SupportPerson = z.infer<typeof supportPersonSchema>;

export const ticketRowSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  /** "TCK-1042". */
  reference: z.string(),
  subject: z.string(),
  topic: z.enum(TICKET_TOPICS),
  priority: z.enum(TICKET_PRIORITIES),
  status: z.enum(TICKET_STATUSES),
  candidate: supportPersonSchema.extend({ email: z.string() }),
  assignee: supportPersonSchema.nullable(),
  createdAt: iso,
  lastActivityAt: iso,
  /** Only while open: when the candidate's unanswered message arrived. */
  waitingSince: iso.nullable(),
  /** Open, no first reply yet, past the priority's target. */
  overdue: z.boolean(),
  replyCount: count,
  hasAttachments: z.boolean(),
});
export type TicketRow = z.infer<typeof ticketRowSchema>;

export const ticketPageSchema = z.object({
  items: z.array(ticketRowSchema),
  total: count,
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  /** Per status, with the other filters applied (for the tabs). */
  counts: z.object({
    all: count,
    open: count,
    awaitingCandidate: count,
    resolved: count,
    closed: count,
  }),
});
export type TicketPage = z.infer<typeof ticketPageSchema>;

export const threadEntrySchema = z.object({
  /** The first entry's id is the ticket id (the original message). */
  id: z.string(),
  kind: z.enum(THREAD_KINDS),
  author: z.object({
    id: z.string().nullable(),
    name: z.string(),
    photoUrl: z.string().nullable(),
  }),
  body: z.string(),
  hasScreenshot: z.boolean(),
  createdAt: iso,
});
export type ThreadEntry = z.infer<typeof threadEntrySchema>;

export const historyEntrySchema = z.object({
  id: z.string(),
  kind: z.enum(HISTORY_KINDS),
  actor: z.object({ kind: z.enum(['administrator', 'candidate']), name: z.string() }).nullable(),
  /** Previous value: a status, priority or topic, or the assignee's full name. */
  from: z.string().nullable(),
  to: z.string().nullable(),
  createdAt: iso,
});
export type HistoryEntry = z.infer<typeof historyEntrySchema>;

export const ticketDetailSchema = ticketRowSchema.extend({
  relatedSession: z.string().nullable(),
  deviceDetails: z.string().nullable(),
  firstRespondedAt: iso.nullable(),
  resolvedAt: iso.nullable(),
  closedAt: iso.nullable(),
  replyDueAt: iso.nullable(),
  candidate: supportPersonSchema.extend({
    email: z.string(),
    /** "usr_2f81c0aa". */
    reference: z.string(),
    status: z.enum(CANDIDATE_STATUSES),
    joinedAt: iso,
    ticketCount: count,
  }),
  /** Oldest first. Notes are internal: only administrators see them. */
  thread: z.array(threadEntrySchema),
  /** Newest first. */
  history: z.array(historyEntrySchema),
});
export type TicketDetail = z.infer<typeof ticketDetailSchema>;

export const supportAgentSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  photoUrl: z.string().nullable(),
  jobTitle: z.string().nullable(),
  isYou: z.boolean(),
  roles: z.array(z.string()),
  open: count,
  awaitingCandidate: count,
  resolvedLast7Days: count,
  lastActiveAt: iso.nullable(),
});
export type SupportAgent = z.infer<typeof supportAgentSchema>;

export const supportAgentsSchema = z.object({
  /** Active administrators who hold tickets.reply, by name. */
  items: z.array(supportAgentSchema),
  /** Open tickets an agent should hold at most (display only). */
  capacity: z.number().int().min(1),
  /** Unresolved tickets with no assignee. */
  unassigned: count,
});
export type SupportAgents = z.infer<typeof supportAgentsSchema>;

export const supportSummarySchema = z.object({
  open: count,
  awaitingCandidate: count,
  unassigned: count,
  mine: count,
  /** Open, no first reply, unassigned (the sidebar badge). */
  waitingFirstReply: count,
  overdue: count,
});
export type SupportSummary = z.infer<typeof supportSummarySchema>;

export type TicketChanges = Partial<{
  status: TicketStatus;
  priority: TicketPriority;
  topic: TicketTopic;
}>;

export interface SupportApi {
  listTickets(query: TicketListQuery): Promise<TicketPage>;
  getTicket(id: string): Promise<TicketDetail>;
  /** The screenshot's bytes (never a public link): show it through an object URL. */
  getScreenshot(id: string, messageId: string): Promise<Blob>;
  /** Status becomes Pending on candidate, or Resolved with `resolve`. */
  reply(id: string, message: string, resolve: boolean): Promise<TicketDetail>;
  addNote(id: string, note: string): Promise<TicketDetail>;
  /** null unassigns. */
  assign(id: string, administratorId: string | null): Promise<TicketDetail>;
  update(id: string, changes: TicketChanges): Promise<TicketDetail>;
  listAgents(): Promise<SupportAgents>;
  getSummary(): Promise<SupportSummary>;
}

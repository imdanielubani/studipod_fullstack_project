import {
  SupportTicketPriority,
  SupportTicketStatus,
  SupportTicketTopic,
} from '../../database/prisma/generated/client';

// Support tickets: shared by the webapp gateway (candidates send them) and the
// admin dashboard (counts and lists). Topics match the webapp's Contact support form.

export const SUPPORT_TOPICS = [
  'video',
  'sessions',
  'partners',
  'billing',
  'account',
  'messages',
  'exams',
  'other',
] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

export const SUPPORT_PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];

export const SUPPORT_STATUSES = ['open', 'awaiting-candidate', 'resolved', 'closed'] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export const TOPIC_TO_DB: Record<SupportTopic, SupportTicketTopic> = {
  video: SupportTicketTopic.VIDEO,
  sessions: SupportTicketTopic.SESSIONS,
  partners: SupportTicketTopic.PARTNERS,
  billing: SupportTicketTopic.BILLING,
  account: SupportTicketTopic.ACCOUNT,
  messages: SupportTicketTopic.MESSAGES,
  exams: SupportTicketTopic.EXAMS,
  other: SupportTicketTopic.OTHER,
};

export const TOPIC_FROM_DB: Record<SupportTicketTopic, SupportTopic> = {
  VIDEO: 'video',
  SESSIONS: 'sessions',
  PARTNERS: 'partners',
  BILLING: 'billing',
  ACCOUNT: 'account',
  MESSAGES: 'messages',
  EXAMS: 'exams',
  OTHER: 'other',
};

export const PRIORITY_FROM_DB: Record<SupportTicketPriority, SupportPriority> = {
  URGENT: 'urgent',
  HIGH: 'high',
  NORMAL: 'normal',
  LOW: 'low',
};

export const STATUS_FROM_DB: Record<SupportTicketStatus, SupportStatus> = {
  OPEN: 'open',
  AWAITING_CANDIDATE: 'awaiting-candidate',
  RESOLVED: 'resolved',
  CLOSED: 'closed',
};

export const STATUS_TO_DB: Record<SupportStatus, SupportTicketStatus> = {
  open: SupportTicketStatus.OPEN,
  'awaiting-candidate': SupportTicketStatus.AWAITING_CANDIDATE,
  resolved: SupportTicketStatus.RESOLVED,
  closed: SupportTicketStatus.CLOSED,
};

export const PRIORITY_TO_DB: Record<SupportPriority, SupportTicketPriority> = {
  urgent: SupportTicketPriority.URGENT,
  high: SupportTicketPriority.HIGH,
  normal: SupportTicketPriority.NORMAL,
  low: SupportTicketPriority.LOW,
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Conversation rules shared by the webapp gateway and the admin dashboard. */
export const SUPPORT_THREAD_RULES = {
  /** A resolved or closed ticket reopens if the candidate replies within 7 days. */
  reopenWindowMs: 7 * DAY_MS,
  /** Most unresolved tickets one support agent should hold (shown, not enforced). */
  agentCapacity: 8,
  /** Longest reply or internal note from support. */
  agentMessageMax: 5000,
} as const;

/** How soon support should first reply, by priority (agreed support targets). */
export const REPLY_TARGET_MS: Record<SupportTicketPriority, number> = {
  URGENT: 1 * HOUR_MS,
  HIGH: 4 * HOUR_MS,
  NORMAL: 8 * HOUR_MS,
  LOW: 24 * HOUR_MS,
};

/** Tickets still being worked on: waiting for support or for the candidate. */
export const UNRESOLVED_STATUSES: readonly SupportTicketStatus[] = [
  SupportTicketStatus.OPEN,
  SupportTicketStatus.AWAITING_CANDIDATE,
];

/** "TCK-1042", how admins refer to a ticket. */
export const ticketReference = (number: number): string => `TCK-${number}`;

/** Waiting for a first reply for longer than its priority allows. */
export function isOverdue(
  ticket: {
    status: SupportTicketStatus;
    priority: SupportTicketPriority;
    createdAt: Date;
    firstRespondedAt: Date | null;
  },
  now: Date,
): boolean {
  return (
    ticket.status === SupportTicketStatus.OPEN &&
    ticket.firstRespondedAt === null &&
    now.getTime() - ticket.createdAt.getTime() > REPLY_TARGET_MS[ticket.priority]
  );
}

/** Candidates' screenshots: JPG or PNG up to 5 MB, the same limit the webapp checks. */
export const SCREENSHOT_RULES = {
  maxBytes: 5 * 1024 * 1024,
  /** A screenshot can be added only shortly after sending, by the same candidate. */
  attachWindowMs: 15 * 60 * 1000,
} as const;

/** The image type, read from the first bytes rather than trusting the file name. */
export function screenshotType(body: Buffer): 'image/png' | 'image/jpeg' | null {
  if (
    body.length >= 8 &&
    body.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  if (body.length >= 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

interface TicketTimes {
  status: SupportTicketStatus;
  resolvedAt: Date | null;
  closedAt: Date | null;
}

/**
 * The last moment a candidate's reply reopens a resolved or closed ticket; null while
 * the ticket is still being worked on.
 */
export function reopenUntil(ticket: TicketTimes): Date | null {
  const since =
    ticket.status === SupportTicketStatus.RESOLVED
      ? ticket.resolvedAt
      : ticket.status === SupportTicketStatus.CLOSED
        ? (ticket.closedAt ?? ticket.resolvedAt)
        : null;
  return since ? new Date(since.getTime() + SUPPORT_THREAD_RULES.reopenWindowMs) : null;
}

/** Whether the candidate can still write on the ticket (reopening it if it was finished). */
export function candidateCanReply(ticket: TicketTimes, now: Date): boolean {
  if (UNRESOLVED_STATUSES.includes(ticket.status)) return true;
  const until = reopenUntil(ticket);
  return until !== null && now.getTime() <= until.getTime();
}

/** Support replied after the candidate last opened the ticket. */
export function hasUnreadReply(ticket: {
  lastAgentReplyAt: Date | null;
  candidateReadAt: Date | null;
}): boolean {
  if (!ticket.lastAgentReplyAt) return false;
  return !ticket.candidateReadAt || ticket.lastAgentReplyAt > ticket.candidateReadAt;
}

/**
 * How a support agent is named to candidates and on tickets: their display name, else
 * their full name. Never their email or anything else about them.
 */
export function agentName(
  administrator: { displayName: string | null; firstName: string; lastName: string } | null,
): string {
  if (!administrator) return 'StudiPod Support';
  const display = administrator.displayName?.trim();
  if (display) return display;
  return `${administrator.firstName} ${administrator.lastName}`.trim() || 'StudiPod Support';
}

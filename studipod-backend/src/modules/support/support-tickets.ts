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

const HOUR_MS = 60 * 60 * 1000;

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

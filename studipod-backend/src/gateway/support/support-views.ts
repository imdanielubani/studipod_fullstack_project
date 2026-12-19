import {
  SupportTicketMessageKind,
  SupportTicketStatus,
  type Prisma,
  type SupportTicket,
} from '../../database/prisma/generated/client';
import {
  agentName,
  candidateCanReply,
  hasUnreadReply,
  reopenUntil,
  STATUS_FROM_DB,
  TOPIC_FROM_DB,
  type SupportStatus,
  type SupportTopic,
} from '../../modules/support/support-tickets';

// How tickets look to the candidate who sent them. Internal notes never get here, and
// support agents are named by their display name only.

export interface SupportTicketView {
  readonly id: string;
  readonly number: number;
  readonly topic: SupportTopic;
  readonly subject: string;
  readonly status: SupportStatus;
  readonly hasScreenshot: boolean;
  readonly createdAt: string;
  /** Support replied and the candidate hasn't opened the ticket since. */
  readonly unread: boolean;
  readonly lastActivityAt: string;
}

export interface SupportThreadEntryView {
  readonly id: string;
  readonly from: 'candidate' | 'support';
  readonly authorName: string;
  readonly body: string;
  readonly hasScreenshot: boolean;
  readonly createdAt: string;
}

export interface SupportTicketDetailView extends SupportTicketView {
  readonly relatedSession: string | null;
  readonly canReply: boolean;
  readonly canClose: boolean;
  readonly reopenUntil: string | null;
  readonly thread: readonly SupportThreadEntryView[];
}

/** The ticket fields the candidate views need. */
export type CandidateTicketRow = Pick<
  SupportTicket,
  | 'id'
  | 'number'
  | 'topic'
  | 'subject'
  | 'message'
  | 'status'
  | 'relatedSession'
  | 'resolvedAt'
  | 'closedAt'
  | 'lastActivityAt'
  | 'lastAgentReplyAt'
  | 'candidateReadAt'
  | 'createdAt'
>;

export interface CandidateThreadMessage {
  readonly id: string;
  readonly kind: SupportTicketMessageKind;
  readonly body: string;
  readonly createdAt: Date;
  readonly administrator: {
    displayName: string | null;
    firstName: string;
    lastName: string;
  } | null;
  readonly screenshot: { messageId: string } | null;
}

export const CANDIDATE_TICKET_SELECT = {
  id: true,
  number: true,
  topic: true,
  subject: true,
  message: true,
  status: true,
  relatedSession: true,
  resolvedAt: true,
  closedAt: true,
  lastActivityAt: true,
  lastAgentReplyAt: true,
  candidateReadAt: true,
  createdAt: true,
  screenshot: { select: { ticketId: true } },
} satisfies Prisma.SupportTicketSelect;

/** Replies the candidate may see (never internal notes), oldest first. */
export const CANDIDATE_THREAD_SELECT = {
  where: { kind: { in: [SupportTicketMessageKind.CANDIDATE, SupportTicketMessageKind.AGENT] } },
  orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  select: {
    id: true,
    kind: true,
    body: true,
    createdAt: true,
    administrator: { select: { displayName: true, firstName: true, lastName: true } },
    screenshot: { select: { messageId: true } },
  },
} satisfies Prisma.SupportTicket$messagesArgs;

export function ticketView(ticket: CandidateTicketRow, hasScreenshot: boolean): SupportTicketView {
  return {
    id: ticket.id,
    number: ticket.number,
    topic: TOPIC_FROM_DB[ticket.topic],
    subject: ticket.subject,
    status: STATUS_FROM_DB[ticket.status],
    hasScreenshot,
    createdAt: ticket.createdAt.toISOString(),
    unread: hasUnreadReply(ticket),
    lastActivityAt: ticket.lastActivityAt.toISOString(),
  };
}

export function ticketDetailView(
  ticket: CandidateTicketRow,
  hasScreenshot: boolean,
  candidateName: string,
  messages: readonly CandidateThreadMessage[],
  now: Date,
): SupportTicketDetailView {
  const until = reopenUntil(ticket);
  const first: SupportThreadEntryView = {
    id: ticket.id,
    from: 'candidate',
    authorName: candidateName,
    body: ticket.message,
    hasScreenshot,
    createdAt: ticket.createdAt.toISOString(),
  };
  return {
    ...ticketView(ticket, hasScreenshot),
    relatedSession: ticket.relatedSession,
    canReply: candidateCanReply(ticket, now),
    canClose: ticket.status !== SupportTicketStatus.CLOSED,
    reopenUntil: until && until.getTime() >= now.getTime() ? until.toISOString() : null,
    thread: [
      first,
      ...messages.map((message) => ({
        id: message.id,
        from:
          message.kind === SupportTicketMessageKind.AGENT
            ? ('support' as const)
            : ('candidate' as const),
        authorName:
          message.kind === SupportTicketMessageKind.AGENT
            ? agentName(message.administrator)
            : candidateName,
        body: message.body,
        hasScreenshot: message.screenshot !== null,
        createdAt: message.createdAt.toISOString(),
      })),
    ],
  };
}

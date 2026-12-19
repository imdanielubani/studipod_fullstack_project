import {
  SupportTicketEventKind,
  SupportTicketMessageKind,
  SupportTicketStatus,
  type Prisma,
  type SupportTicketPriority,
  type SupportTicketTopic,
} from '../../../database/prisma/generated/client';
import {
  isOverdue,
  PRIORITY_FROM_DB,
  REPLY_TARGET_MS,
  STATUS_FROM_DB,
  TOPIC_FROM_DB,
  ticketReference,
  type SupportPriority,
  type SupportStatus,
  type SupportTopic,
} from '../../support/support-tickets';
import type { UserListStatus } from '../users/admin-users.constants';
import { fullName, listStatus, userReference } from '../users/admin-users-present';

// How tickets look on the admin dashboard (Support › Tickets and the ticket page).
// Pure mapping: the services load the rows.

export interface AdminSupportContext {
  readonly now: Date;
  photoUrl(key: string | null): string | null;
}

export interface PersonView {
  readonly id: string;
  readonly name: string;
  readonly photoUrl: string | null;
}

export interface AdminTicketRow {
  readonly id: string;
  readonly number: number;
  readonly reference: string;
  readonly subject: string;
  readonly topic: SupportTopic;
  readonly priority: SupportPriority;
  readonly status: SupportStatus;
  readonly candidate: PersonView & { readonly email: string };
  readonly assignee: PersonView | null;
  readonly createdAt: string;
  readonly lastActivityAt: string;
  readonly waitingSince: string | null;
  readonly overdue: boolean;
  readonly replyCount: number;
  readonly hasAttachments: boolean;
}

export interface AdminTicketPage {
  readonly items: AdminTicketRow[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly counts: {
    readonly all: number;
    readonly open: number;
    readonly awaitingCandidate: number;
    readonly resolved: number;
    readonly closed: number;
  };
}

export type ThreadKind = 'candidate' | 'agent' | 'note';

export interface AdminThreadEntry {
  readonly id: string;
  readonly kind: ThreadKind;
  readonly author: {
    readonly id: string | null;
    readonly name: string;
    readonly photoUrl: string | null;
  };
  readonly body: string;
  readonly hasScreenshot: boolean;
  readonly createdAt: string;
}

export type HistoryKind =
  | 'created'
  | 'assigned'
  | 'unassigned'
  | 'status'
  | 'priority'
  | 'topic'
  | 'replied'
  | 'note'
  | 'candidate-replied'
  | 'reopened'
  | 'closed-by-candidate';

export interface AdminHistoryEntry {
  readonly id: string;
  readonly kind: HistoryKind;
  readonly actor: { readonly kind: 'administrator' | 'candidate'; readonly name: string } | null;
  readonly from: string | null;
  readonly to: string | null;
  readonly createdAt: string;
}

export interface AdminTicketDetail extends AdminTicketRow {
  readonly relatedSession: string | null;
  readonly deviceDetails: string | null;
  readonly firstRespondedAt: string | null;
  readonly resolvedAt: string | null;
  readonly closedAt: string | null;
  readonly replyDueAt: string | null;
  readonly candidate: AdminTicketRow['candidate'] & {
    readonly reference: string;
    readonly status: UserListStatus;
    readonly joinedAt: string;
    readonly ticketCount: number;
  };
  readonly thread: AdminThreadEntry[];
  readonly history: AdminHistoryEntry[];
}

const PERSON = { select: { id: true, firstName: true, lastName: true, photoKey: true } } as const;

export const ADMIN_TICKET_ROW_SELECT = {
  id: true,
  number: true,
  subject: true,
  topic: true,
  priority: true,
  status: true,
  createdAt: true,
  lastActivityAt: true,
  waitingSince: true,
  firstRespondedAt: true,
  user: { select: { id: true, firstName: true, lastName: true, email: true, photoKey: true } },
  assignedTo: PERSON,
  screenshot: { select: { ticketId: true } },
  messages: {
    where: { screenshot: { isNot: null } },
    select: { id: true },
    take: 1,
  },
  _count: {
    select: { messages: { where: { kind: { not: SupportTicketMessageKind.NOTE } } } },
  },
} satisfies Prisma.SupportTicketSelect;

export type AdminTicketRowRecord = Prisma.SupportTicketGetPayload<{
  select: typeof ADMIN_TICKET_ROW_SELECT;
}>;

const ADMIN_NAME = {
  select: { id: true, firstName: true, lastName: true, displayName: true, photoKey: true },
} as const;

export const ADMIN_TICKET_DETAIL_SELECT = {
  ...ADMIN_TICKET_ROW_SELECT,
  message: true,
  relatedSession: true,
  deviceDetails: true,
  resolvedAt: true,
  closedAt: true,
  user: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      photoKey: true,
      status: true,
      emailVerifiedAt: true,
      createdAt: true,
      deactivationRequest: { select: { status: true } },
      _count: { select: { supportTickets: true } },
    },
  },
} satisfies Prisma.SupportTicketSelect;

/** The conversation after the first message, notes included, oldest first. */
export const ADMIN_THREAD_ARGS = {
  orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  select: {
    id: true,
    kind: true,
    body: true,
    createdAt: true,
    administrator: ADMIN_NAME,
    screenshot: { select: { messageId: true } },
  },
} satisfies Prisma.SupportTicketMessageFindManyArgs;

export const ADMIN_HISTORY_ARGS = {
  orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  select: {
    id: true,
    kind: true,
    fromValue: true,
    toValue: true,
    createdAt: true,
    administrator: ADMIN_NAME,
  },
} satisfies Prisma.SupportTicketEventFindManyArgs;

export type AdminTicketDetailRecord = Prisma.SupportTicketGetPayload<{
  select: typeof ADMIN_TICKET_DETAIL_SELECT;
}>;
export type AdminThreadRecord = Prisma.SupportTicketMessageGetPayload<typeof ADMIN_THREAD_ARGS>;
export type AdminHistoryRecord = Prisma.SupportTicketEventGetPayload<typeof ADMIN_HISTORY_ARGS>;

/** Administrators are named by their full name to other administrators. */
const adminName = (admin: { firstName: string; lastName: string }): string =>
  fullName(admin.firstName, admin.lastName);

function person(
  ctx: AdminSupportContext,
  who: { id: string; firstName: string; lastName: string; photoKey: string | null },
): PersonView {
  return {
    id: who.id,
    name: fullName(who.firstName, who.lastName),
    photoUrl: ctx.photoUrl(who.photoKey),
  };
}

export function ticketRow(ctx: AdminSupportContext, ticket: AdminTicketRowRecord): AdminTicketRow {
  return {
    id: ticket.id,
    number: ticket.number,
    reference: ticketReference(ticket.number),
    subject: ticket.subject,
    topic: TOPIC_FROM_DB[ticket.topic],
    priority: PRIORITY_FROM_DB[ticket.priority],
    status: STATUS_FROM_DB[ticket.status],
    candidate: { ...person(ctx, ticket.user), email: ticket.user.email },
    assignee: ticket.assignedTo ? person(ctx, ticket.assignedTo) : null,
    createdAt: ticket.createdAt.toISOString(),
    lastActivityAt: ticket.lastActivityAt.toISOString(),
    waitingSince:
      ticket.status === SupportTicketStatus.OPEN && ticket.waitingSince
        ? ticket.waitingSince.toISOString()
        : null,
    overdue: isOverdue(ticket, ctx.now),
    replyCount: ticket._count.messages,
    hasAttachments: ticket.screenshot !== null || ticket.messages.length > 0,
  };
}

const HISTORY_KINDS: Record<SupportTicketEventKind, HistoryKind> = {
  ASSIGNED: 'assigned',
  UNASSIGNED: 'unassigned',
  STATUS: 'status',
  PRIORITY: 'priority',
  TOPIC: 'topic',
  REPLIED: 'replied',
  NOTE: 'note',
  CANDIDATE_REPLIED: 'candidate-replied',
  REOPENED: 'reopened',
  CLOSED_BY_CANDIDATE: 'closed-by-candidate',
};

const CANDIDATE_EVENTS: readonly SupportTicketEventKind[] = [
  SupportTicketEventKind.CANDIDATE_REPLIED,
  SupportTicketEventKind.REOPENED,
  SupportTicketEventKind.CLOSED_BY_CANDIDATE,
];

/** Stored values are database enum names; the dashboard gets API values. */
function historyValue(kind: SupportTicketEventKind, value: string | null): string | null {
  if (value === null) return null;
  if (kind === SupportTicketEventKind.TOPIC) {
    return TOPIC_FROM_DB[value as SupportTicketTopic] ?? value;
  }
  if (kind === SupportTicketEventKind.PRIORITY) {
    return PRIORITY_FROM_DB[value as SupportTicketPriority] ?? value;
  }
  if (value in STATUS_FROM_DB) return STATUS_FROM_DB[value as SupportTicketStatus];
  return value;
}

function historyEntry(event: AdminHistoryRecord, candidateName: string): AdminHistoryEntry {
  const actor = event.administrator
    ? { kind: 'administrator' as const, name: adminName(event.administrator) }
    : CANDIDATE_EVENTS.includes(event.kind)
      ? { kind: 'candidate' as const, name: candidateName }
      : null;
  return {
    id: event.id,
    kind: HISTORY_KINDS[event.kind],
    actor,
    from: historyValue(event.kind, event.fromValue),
    to: historyValue(event.kind, event.toValue),
    createdAt: event.createdAt.toISOString(),
  };
}

const THREAD_KINDS: Record<SupportTicketMessageKind, ThreadKind> = {
  CANDIDATE: 'candidate',
  AGENT: 'agent',
  NOTE: 'note',
};

export function ticketDetail(
  ctx: AdminSupportContext,
  ticket: AdminTicketDetailRecord,
  thread: readonly AdminThreadRecord[],
  history: readonly AdminHistoryRecord[],
): AdminTicketDetail {
  const row = ticketRow(ctx, ticket);
  const candidate = row.candidate;
  const candidateAuthor = {
    id: ticket.user.id,
    name: candidate.name,
    photoUrl: candidate.photoUrl,
  };
  return {
    ...row,
    relatedSession: ticket.relatedSession,
    deviceDetails: ticket.deviceDetails,
    firstRespondedAt: ticket.firstRespondedAt?.toISOString() ?? null,
    resolvedAt: ticket.resolvedAt?.toISOString() ?? null,
    closedAt: ticket.closedAt?.toISOString() ?? null,
    replyDueAt:
      ticket.firstRespondedAt === null
        ? new Date(ticket.createdAt.getTime() + REPLY_TARGET_MS[ticket.priority]).toISOString()
        : null,
    candidate: {
      ...candidate,
      reference: userReference(ticket.user.id),
      status: listStatus({
        status: ticket.user.status,
        emailVerifiedAt: ticket.user.emailVerifiedAt,
        deactivationStatus: ticket.user.deactivationRequest?.status ?? null,
      }),
      joinedAt: ticket.user.createdAt.toISOString(),
      ticketCount: ticket.user._count.supportTickets,
    },
    thread: [
      {
        id: ticket.id,
        kind: 'candidate',
        author: candidateAuthor,
        body: ticket.message,
        hasScreenshot: ticket.screenshot !== null,
        createdAt: ticket.createdAt.toISOString(),
      },
      ...thread.map((message) => ({
        id: message.id,
        kind: THREAD_KINDS[message.kind],
        author:
          message.kind === SupportTicketMessageKind.CANDIDATE
            ? candidateAuthor
            : message.administrator
              ? person(ctx, message.administrator)
              : { id: null, name: 'Former administrator', photoUrl: null },
        body: message.body,
        hasScreenshot: message.screenshot !== null,
        createdAt: message.createdAt.toISOString(),
      })),
    ],
    history: [
      ...history.map((event) => historyEntry(event, candidate.name)),
      {
        id: `${ticket.id}-created`,
        kind: 'created',
        actor: { kind: 'candidate', name: candidate.name },
        from: null,
        to: null,
        createdAt: ticket.createdAt.toISOString(),
      },
    ],
  };
}

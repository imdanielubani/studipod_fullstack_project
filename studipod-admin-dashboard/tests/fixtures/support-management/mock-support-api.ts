import { ApiError } from '@/services/http/api-error';

import {
  SUPPORT_ERROR_CODES as CODES,
  SUPPORT_LIMITS,
  type HistoryEntry,
  type SupportApi,
  type TicketDetail,
  type TicketListQuery,
  type TicketRow,
  type TicketStatus,
} from '@/features/support-management/api/contract';
import {
  MOCK_AGENTS,
  MOCK_PNG,
  seedTickets,
} from '@tests/fixtures/support-management/mock-support-data';

/**
 * Test-only support API. Data lives in memory for the
 * page load and follows the backend's rules: 20 tickets a page, latest activity first;
 * a reply makes the ticket Pending on candidate (or Resolved); only support agents can be
 * assigned; notes stay internal.
 */
const DEFAULT_LATENCY_MS = 400;
const PAGE_SIZE = 20;
const CAPACITY = 8;
const ME = MOCK_AGENTS[0]!;
const ME_PERSON = { id: ME.id, name: ME.name, photoUrl: ME.photoUrl };

function fail(status: number, code: string, message: string, field?: string): never {
  throw new ApiError({
    status,
    code,
    message,
    requestId: 'mock_req',
    fieldErrors: field ? [{ field, issue: 'invalid' }] : [],
  });
}

function checkText(text: string, field: string): string {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > SUPPORT_LIMITS.message) {
    fail(400, CODES.validation, 'Some fields are missing or invalid.', field);
  }
  return trimmed;
}

const rowOf = (ticket: TicketDetail): TicketRow => ({
  id: ticket.id,
  number: ticket.number,
  reference: ticket.reference,
  subject: ticket.subject,
  topic: ticket.topic,
  priority: ticket.priority,
  status: ticket.status,
  candidate: {
    id: ticket.candidate.id,
    name: ticket.candidate.name,
    photoUrl: ticket.candidate.photoUrl,
    email: ticket.candidate.email,
  },
  assignee: ticket.assignee,
  createdAt: ticket.createdAt,
  lastActivityAt: ticket.lastActivityAt,
  waitingSince: ticket.waitingSince,
  overdue: ticket.overdue,
  replyCount: ticket.replyCount,
  hasAttachments: ticket.hasAttachments,
});

/** TCK-1042 or 1042, subject, or the candidate's full name or email. */
function matchesSearch(ticket: TicketDetail, search: string): boolean {
  const term = search.trim().toLowerCase();
  if (!term) return true;
  const number = term.replace(/^tck-?/, '');
  if (/^\d+$/.test(number)) return String(ticket.number) === number;
  return [ticket.subject, ticket.candidate.name, ticket.candidate.email].some((text) =>
    text.toLowerCase().includes(term),
  );
}

function matchesAssignee(ticket: TicketDetail, assignee: string | null): boolean {
  if (!assignee) return true;
  if (assignee === 'unassigned') return ticket.assignee === null;
  const id = assignee === 'me' ? ME.id : assignee;
  return ticket.assignee?.id === id;
}

const day = (iso: string) => iso.slice(0, 10);
const isUnresolved = (status: TicketStatus) => status === 'open' || status === 'awaiting-candidate';

export function createMockSupportApi({
  latencyMs = DEFAULT_LATENCY_MS,
  pageSize = PAGE_SIZE,
}: { latencyMs?: number; pageSize?: number } = {}): SupportApi {
  const wait = () => new Promise((resolve) => setTimeout(resolve, latencyMs));
  let tickets = seedTickets(Date.now());

  const find = (id: string): TicketDetail =>
    tickets.find((t) => t.id === id) ?? fail(404, CODES.notFound, 'We couldn’t find this ticket.');

  /** Saves the ticket with history entries by this administrator (newest first). */
  const save = (
    ticket: TicketDetail,
    change: Partial<TicketDetail>,
    entries: ReadonlyArray<Omit<HistoryEntry, 'id' | 'actor' | 'createdAt'>>,
  ): TicketDetail => {
    const at = new Date().toISOString();
    const stamp = Date.now();
    const next: TicketDetail = {
      ...ticket,
      ...change,
      lastActivityAt: at,
      history: [
        ...entries.map((entry, index) => ({
          ...entry,
          id: `${ticket.id}-${entry.kind}-${stamp}-${index}`,
          actor: { kind: 'administrator' as const, name: ME.name },
          createdAt: at,
        })),
        ...ticket.history,
      ],
    };
    tickets = tickets.map((t) => (t.id === ticket.id ? next : t));
    return next;
  };

  /** What a status change also sets (times, waiting, overdue). */
  const statusFields = (ticket: TicketDetail, status: TicketStatus): Partial<TicketDetail> => {
    const at = new Date().toISOString();
    return {
      status,
      waitingSince: status === 'open' ? (ticket.waitingSince ?? at) : null,
      overdue: status === 'open' ? ticket.overdue : false,
      resolvedAt: status === 'resolved' ? at : isUnresolved(status) ? null : ticket.resolvedAt,
      closedAt: status === 'closed' ? at : isUnresolved(status) ? null : ticket.closedAt,
    };
  };

  return {
    async listTickets(query: TicketListQuery) {
      await wait();
      if (query.search.trim().length > SUPPORT_LIMITS.search) {
        fail(400, CODES.validation, 'Some fields are missing or invalid.', 'search');
      }
      const base = tickets
        .filter((t) => !query.priority || t.priority === query.priority)
        .filter((t) => !query.topic || t.topic === query.topic)
        .filter((t) => matchesAssignee(t, query.assignee))
        .filter((t) => !query.from || day(t.createdAt) >= query.from)
        .filter((t) => !query.to || day(t.createdAt) <= query.to)
        .filter((t) => matchesSearch(t, query.search))
        .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
      const inStatus = base.filter((t) => query.status === 'all' || t.status === query.status);
      const count = (status: TicketStatus) => base.filter((t) => t.status === status).length;
      const start = (query.page - 1) * pageSize;
      return {
        items: inStatus.slice(start, start + pageSize).map(rowOf),
        total: inStatus.length,
        page: query.page,
        pageSize,
        counts: {
          all: base.length,
          open: count('open'),
          awaitingCandidate: count('awaiting-candidate'),
          resolved: count('resolved'),
          closed: count('closed'),
        },
      };
    },

    async getTicket(id) {
      await wait();
      return find(id);
    },

    async getScreenshot(id, messageId) {
      await wait();
      const entry = find(id).thread.find((e) => e.id === messageId);
      if (!entry?.hasScreenshot) fail(404, CODES.notFound, 'There is no screenshot.');
      return new Blob([MOCK_PNG], { type: 'image/png' });
    },

    async reply(id, message, resolve) {
      await wait();
      const body = checkText(message, 'message');
      const ticket = find(id);
      const at = new Date().toISOString();
      const status: TicketStatus = resolve ? 'resolved' : 'awaiting-candidate';
      return save(
        ticket,
        {
          ...statusFields(ticket, status),
          firstRespondedAt: ticket.firstRespondedAt ?? at,
          replyDueAt: null,
          replyCount: ticket.replyCount + 1,
          thread: [
            ...ticket.thread,
            {
              id: `${id}-reply-${Date.now()}`,
              kind: 'agent',
              author: ME_PERSON,
              body,
              hasScreenshot: false,
              createdAt: at,
            },
          ],
        },
        [
          ...(ticket.status === status
            ? []
            : [{ kind: 'status' as const, from: ticket.status, to: status }]),
          { kind: 'replied', from: null, to: null },
        ],
      );
    },

    async addNote(id, note) {
      await wait();
      const body = checkText(note, 'note');
      const ticket = find(id);
      return save(
        ticket,
        {
          thread: [
            ...ticket.thread,
            {
              id: `${id}-note-${Date.now()}`,
              kind: 'note',
              author: ME_PERSON,
              body,
              hasScreenshot: false,
              createdAt: new Date().toISOString(),
            },
          ],
        },
        [{ kind: 'note', from: null, to: null }],
      );
    },

    async assign(id, administratorId) {
      await wait();
      const ticket = find(id);
      if (administratorId === null) {
        if (!ticket.assignee) return ticket;
        return save(ticket, { assignee: null }, [
          { kind: 'unassigned', from: ticket.assignee.name, to: null },
        ]);
      }
      const agent = MOCK_AGENTS.find((a) => a.id === administratorId);
      if (!agent) fail(409, CODES.invalidAssignee, 'They aren’t a support agent.');
      if (ticket.assignee?.id === agent.id) return ticket;
      return save(
        ticket,
        { assignee: { id: agent.id, name: agent.name, photoUrl: agent.photoUrl } },
        [{ kind: 'assigned', from: ticket.assignee?.name ?? null, to: agent.name }],
      );
    },

    async update(id, changes) {
      await wait();
      if (!changes.status && !changes.priority && !changes.topic) {
        fail(400, CODES.validation, 'Choose something to change.');
      }
      const ticket = find(id);
      const entries: Array<Omit<HistoryEntry, 'id' | 'actor' | 'createdAt'>> = [];
      let change: Partial<TicketDetail> = {};
      if (changes.status && changes.status !== ticket.status) {
        change = { ...change, ...statusFields(ticket, changes.status) };
        entries.push({ kind: 'status', from: ticket.status, to: changes.status });
      }
      if (changes.priority && changes.priority !== ticket.priority) {
        change = { ...change, priority: changes.priority };
        entries.push({ kind: 'priority', from: ticket.priority, to: changes.priority });
      }
      if (changes.topic && changes.topic !== ticket.topic) {
        change = { ...change, topic: changes.topic };
        entries.push({ kind: 'topic', from: ticket.topic, to: changes.topic });
      }
      return entries.length === 0 ? ticket : save(ticket, change, entries);
    },

    async listAgents() {
      await wait();
      const held = (agentId: string, status: TicketStatus) =>
        tickets.filter((t) => t.assignee?.id === agentId && t.status === status).length;
      return {
        items: MOCK_AGENTS.map((agent) => ({
          ...agent,
          open: held(agent.id, 'open'),
          awaitingCandidate: held(agent.id, 'awaiting-candidate'),
          lastActiveAt: agent.isYou ? new Date().toISOString() : agent.lastActiveAt,
        })),
        capacity: CAPACITY,
        unassigned: tickets.filter((t) => isUnresolved(t.status) && !t.assignee).length,
      };
    },

    async getSummary() {
      await wait();
      const unresolved = tickets.filter((t) => isUnresolved(t.status));
      return {
        open: tickets.filter((t) => t.status === 'open').length,
        awaitingCandidate: tickets.filter((t) => t.status === 'awaiting-candidate').length,
        unassigned: unresolved.filter((t) => !t.assignee).length,
        mine: unresolved.filter((t) => t.assignee?.id === ME.id).length,
        waitingFirstReply: tickets.filter(
          (t) => t.status === 'open' && !t.firstRespondedAt && !t.assignee,
        ).length,
        overdue: tickets.filter((t) => t.overdue).length,
      };
    },
  };
}

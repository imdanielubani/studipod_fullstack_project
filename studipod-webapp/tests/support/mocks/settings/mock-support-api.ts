import { ApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

import {
  SUPPORT_ERROR_CODES,
  type SupportApi,
  type SupportThreadMessage,
  type SupportTicket,
  type SupportTicketDetail,
} from '@/features/settings/api/contract';

/**
 * Development-only support API (tests only): tickets live in memory for
 * the page load and are numbered like the backend's. One answered ticket (#1000) is there
 * from the start, so the conversation page has something to show; new ones start at #1001.
 */
const LATENCY_MS = 600;
const REOPEN_DAYS = 7;
const DAY_MS = 86_400_000;
const FIRST_NUMBER = 1000;
const wait = () => new Promise((resolve) => setTimeout(resolve, LATENCY_MS));

function candidateName(): string {
  const candidate = useSessionStore.getState().session?.candidate;
  return candidate ? `${candidate.firstName} ${candidate.lastName}`.trim() : '';
}

function seededTicket(now: number): SupportTicketDetail {
  const sent = new Date(now - 2 * DAY_MS).toISOString();
  const answered = new Date(now - DAY_MS).toISOString();
  return {
    id: 'mock-ticket-1000',
    number: FIRST_NUMBER,
    topic: 'video',
    subject: 'My call paused after 18 minutes',
    status: 'awaiting-candidate',
    hasScreenshot: false,
    createdAt: sent,
    unread: true,
    lastActivityAt: answered,
    relatedSession: null,
    canReply: true,
    canClose: true,
    reopenUntil: null,
    thread: [
      {
        id: 'mock-ticket-1000',
        from: 'candidate',
        authorName: candidateName(),
        body: 'My session paused at about 19:18 and never came back.',
        hasScreenshot: false,
        createdAt: sent,
      },
      {
        id: 'mock-reply-1',
        from: 'support',
        authorName: 'Grace Hopper',
        body: 'Thanks for telling us. Free sessions pause after 20 minutes of video each day. Did that happen here?',
        hasScreenshot: false,
        createdAt: answered,
      },
    ],
  };
}

/** The list item for a ticket (no conversation). */
function listItemOf(detail: SupportTicketDetail): SupportTicket {
  return {
    id: detail.id,
    number: detail.number,
    topic: detail.topic,
    subject: detail.subject,
    status: detail.status,
    hasScreenshot: detail.hasScreenshot,
    createdAt: detail.createdAt,
    unread: detail.unread,
    lastActivityAt: detail.lastActivityAt,
  };
}

function notFound(): ApiError {
  return new ApiError({ status: 404, code: SUPPORT_ERROR_CODES.notFound, message: 'Not found.' });
}

function locked(): ApiError {
  return new ApiError({
    status: 409,
    code: SUPPORT_ERROR_CODES.ticketLocked,
    message: 'This ticket was closed more than 7 days ago. Send a new ticket instead.',
  });
}

export function createMockSupportApi(): SupportApi {
  let tickets: SupportTicketDetail[] = [seededTicket(Date.now())];
  const screenshots = new Map<string, Blob>();

  const find = (ticketId: string) => {
    const found = tickets.find((ticket) => ticket.id === ticketId);
    if (!found) throw notFound();
    return found;
  };
  const save = (updated: SupportTicketDetail) => {
    tickets = tickets.map((ticket) => (ticket.id === updated.id ? updated : ticket));
    return updated;
  };
  const withScreenshot = (ticketId: string, messageId: string, file: Blob) => {
    const found = find(ticketId);
    screenshots.set(`${ticketId}:${messageId}`, file);
    const thread = found.thread.map((message) =>
      message.id === messageId ? { ...message, hasScreenshot: true } : message,
    );
    return save({ ...found, hasScreenshot: true, thread });
  };

  return {
    async contactDetails() {
      await wait();
      return {
        supportEmail: 'support@studipod.com',
        phoneLabel: 'Contact Center',
        phone: '02013303366',
      };
    },
    async createTicket(input) {
      await wait();
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const ticket: SupportTicketDetail = {
        id,
        number: FIRST_NUMBER + tickets.length,
        topic: input.topic,
        subject: input.subject.trim(),
        status: 'open',
        hasScreenshot: false,
        createdAt: now,
        unread: false,
        lastActivityAt: now,
        relatedSession: input.relatedSession ?? null,
        canReply: true,
        canClose: true,
        reopenUntil: null,
        thread: [
          {
            id,
            from: 'candidate',
            authorName: candidateName(),
            body: input.message.trim(),
            hasScreenshot: false,
            createdAt: now,
          },
        ],
      };
      tickets = [ticket, ...tickets];
      return listItemOf(ticket);
    },
    async listTickets() {
      await wait();
      return [...tickets]
        .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))
        .map(listItemOf);
    },
    async attachScreenshot(ticketId, file) {
      await wait();
      return listItemOf(withScreenshot(ticketId, ticketId, file));
    },
    async summary() {
      await wait();
      return { unread: tickets.filter((ticket) => ticket.unread).length };
    },
    async getTicket(ticketId) {
      await wait();
      return save({ ...find(ticketId), unread: false });
    },
    async reply(ticketId, message) {
      await wait();
      const found = find(ticketId);
      if (!found.canReply) throw locked();
      const now = new Date().toISOString();
      const entry: SupportThreadMessage = {
        id: crypto.randomUUID(),
        from: 'candidate',
        authorName: candidateName(),
        body: message.trim(),
        hasScreenshot: false,
        createdAt: now,
      };
      return save({
        ...found,
        status: 'open',
        canClose: true,
        reopenUntil: null,
        lastActivityAt: now,
        thread: [...found.thread, entry],
      });
    },
    async attachReplyScreenshot(ticketId, messageId, file) {
      await wait();
      return withScreenshot(ticketId, messageId, file);
    },
    async closeTicket(ticketId) {
      await wait();
      const found = find(ticketId);
      if (found.status === 'closed') return found;
      const now = Date.now();
      return save({
        ...found,
        status: 'closed',
        canClose: false,
        reopenUntil: new Date(now + REOPEN_DAYS * DAY_MS).toISOString(),
        lastActivityAt: new Date(now).toISOString(),
      });
    },
    async screenshot(ticketId, messageId) {
      await wait();
      const blob = screenshots.get(`${ticketId}:${messageId}`);
      if (!blob) throw notFound();
      return blob;
    },
  };
}

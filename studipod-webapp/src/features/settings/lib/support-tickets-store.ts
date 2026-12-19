import { create } from 'zustand';

import { loadSupportApi, type SupportTicket, type SupportTicketDetail } from '../api';

type ListStatus = 'idle' | 'loading' | 'ready' | 'error';

type SupportTicketsState = {
  /** The candidate's tickets, most recent activity first; null until loaded. */
  tickets: SupportTicket[] | null;
  status: ListStatus;
  /** Tickets with a support reply the candidate hasn't read (GET /support/tickets/summary). */
  unread: number;
  loadTickets: () => Promise<void>;
  loadSummary: () => Promise<void>;
  /** After opening a ticket (the backend marks it read): the list and the count again. */
  refresh: () => Promise<void>;
  /** Puts what a ticket page learnt into the list straight away (read, new status). */
  applyDetail: (detail: SupportTicketDetail) => void;
  reset: () => void;
};

const INITIAL = { tickets: null, status: 'idle' as ListStatus, unread: 0 };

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

function byActivity(a: SupportTicket, b: SupportTicket): number {
  return b.lastActivityAt.localeCompare(a.lastActivityAt);
}

/** "My tickets" and the unread count Help shows, shared by Help, Contact support and a ticket. */
export const useSupportTicketsStore = create<SupportTicketsState>()((set, get) => ({
  ...INITIAL,
  async loadTickets() {
    set((state) => ({ status: state.tickets ? state.status : 'loading' }));
    try {
      const api = await loadSupportApi();
      const tickets = await api.listTickets();
      set({ tickets: [...tickets].sort(byActivity), status: 'ready' });
    } catch {
      // A list already on screen stays; only a first load shows the error.
      set((state) => ({ status: state.tickets ? 'ready' : 'error' }));
    }
  },
  async loadSummary() {
    try {
      const api = await loadSupportApi();
      const { unread } = await api.summary();
      set({ unread });
    } catch {
      // The dot is a hint: without the count Help simply shows none.
    }
  },
  async refresh() {
    await Promise.all([get().loadTickets(), get().loadSummary()]);
  },
  applyDetail(detail) {
    set((state) => {
      const item = listItemOf(detail);
      const previous = state.tickets?.find((ticket) => ticket.id === item.id);
      const tickets = state.tickets
        ? [item, ...state.tickets.filter((ticket) => ticket.id !== item.id)].sort(byActivity)
        : null;
      const wasUnread = previous?.unread === true && !item.unread;
      return { tickets, unread: wasUnread ? Math.max(0, state.unread - 1) : state.unread };
    });
  },
  reset() {
    set(INITIAL);
  },
}));

import type { SupportApi, SupportTicket } from './contract';

/**
 * Development-only support API (NEXT_PUBLIC_AUTH_MOCK=true): tickets live in memory for
 * the page load and are numbered like the backend's, from 1001.
 */
const LATENCY_MS = 600;
const wait = () => new Promise((resolve) => setTimeout(resolve, LATENCY_MS));

export function createMockSupportApi(): SupportApi {
  let tickets: SupportTicket[] = [];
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
      const ticket: SupportTicket = {
        id: crypto.randomUUID(),
        number: 1001 + tickets.length,
        topic: input.topic,
        subject: input.subject.trim(),
        status: 'open',
        hasScreenshot: false,
        createdAt: new Date().toISOString(),
      };
      tickets = [ticket, ...tickets];
      return ticket;
    },
    async listTickets() {
      await wait();
      return tickets;
    },
    async attachScreenshot(ticketId) {
      await wait();
      const found = tickets.find((ticket) => ticket.id === ticketId);
      if (!found) throw new Error('Unknown ticket');
      const updated = { ...found, hasScreenshot: true };
      tickets = tickets.map((ticket) => (ticket.id === ticketId ? updated : ticket));
      return updated;
    },
  };
}

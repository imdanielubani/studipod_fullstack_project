import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';

import { DEFAULT_TICKET_QUERY, type SupportApi } from '@/features/support-management/api/contract';

/** Renders with a fresh query client (no retries). */
export function renderPage(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

/** The id of the ticket with this reference ("TCK-1042"). */
export async function ticketIdOf(api: SupportApi, reference: string): Promise<string> {
  const page = await api.listTickets({ ...DEFAULT_TICKET_QUERY, search: reference });
  const ticket = page.items.find((t) => t.reference === reference);
  if (!ticket) throw new Error(`No ticket ${reference}`);
  return ticket.id;
}

/** jsdom has no <dialog> methods. */
export function polyfillDialog() {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
}

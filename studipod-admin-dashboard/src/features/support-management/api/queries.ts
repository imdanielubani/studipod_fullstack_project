'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { SupportApi, TicketChanges, TicketDetail, TicketListQuery } from './contract';
import { loadSupportApi } from './index';

/** The sidebar badge and the summary refresh every minute, like the other counts. */
export const SUPPORT_SUMMARY_REFRESH_MS = 60_000;

/** Query keys for the support screens. */
export const supportKeys = {
  all: ['support'] as const,
  lists: () => [...supportKeys.all, 'list'] as const,
  list: (query: TicketListQuery) => [...supportKeys.lists(), query] as const,
  ticket: (id: string) => [...supportKeys.all, 'ticket', id] as const,
  screenshot: (id: string, messageId: string) =>
    [...supportKeys.all, 'screenshot', id, messageId] as const,
  agents: () => [...supportKeys.all, 'agents'] as const,
  summary: () => [...supportKeys.all, 'summary'] as const,
};

/** One page of tickets. The previous page stays on screen while the next one loads. */
export const useTicketList = (query: TicketListQuery, enabled = true) =>
  useQuery({
    queryKey: supportKeys.list(query),
    queryFn: async () => (await loadSupportApi()).listTickets(query),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useTicket = (id: string, enabled = true) =>
  useQuery({
    queryKey: supportKeys.ticket(id),
    queryFn: async () => (await loadSupportApi()).getTicket(id),
    enabled,
  });

/** Support agents (also the assignee picker). */
export const useSupportAgents = (enabled = true) =>
  useQuery({
    queryKey: supportKeys.agents(),
    queryFn: async () => (await loadSupportApi()).listAgents(),
    enabled,
  });

/** Ticket totals for the sidebar badge (tickets.view only), refreshed every minute. */
export const useSupportSummary = (enabled = true) =>
  useQuery({
    queryKey: supportKeys.summary(),
    queryFn: async () => (await loadSupportApi()).getSummary(),
    refetchInterval: SUPPORT_SUMMARY_REFRESH_MS,
    enabled,
  });

/** What an agent can do on a ticket. Each answers with the ticket as it is now. */
export type TicketAction =
  | { kind: 'reply'; ticketId: string; message: string; resolve: boolean }
  | { kind: 'note'; ticketId: string; note: string }
  | { kind: 'assign'; ticketId: string; administratorId: string | null }
  | { kind: 'update'; ticketId: string; changes: TicketChanges };

function run(api: SupportApi, action: TicketAction): Promise<TicketDetail> {
  switch (action.kind) {
    case 'reply':
      return api.reply(action.ticketId, action.message, action.resolve);
    case 'note':
      return api.addNote(action.ticketId, action.note);
    case 'assign':
      return api.assign(action.ticketId, action.administratorId);
    case 'update':
      return api.update(action.ticketId, action.changes);
  }
}

/**
 * Runs a ticket action. The page shows the returned ticket straight away; the lists, the
 * agents' loads, the summary (sidebar badge) and the dashboard numbers refresh.
 */
export function useTicketAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: TicketAction) => run(await loadSupportApi(), action),
    onSuccess: (detail) => {
      queryClient.setQueryData(supportKeys.ticket(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: supportKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: supportKeys.agents() });
      void queryClient.invalidateQueries({ queryKey: supportKeys.summary() });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

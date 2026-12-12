'use client';

import { useQuery } from '@tanstack/react-query';

import { isApiError } from '@/lib/api/api-error';

import { loadMessagesApi, MESSAGES_ERROR_CODES, type MessagesApi } from '../api';

export const messagesKeys = {
  all: ['messages'] as const,
  conversations: ['messages', 'conversations'] as const,
  unread: ['messages', 'unread'] as const,
  thread: (id: string) => ['messages', 'thread', id] as const,
};

/** How often each part checks for new messages while the page is open and visible. */
export const MESSAGES_POLL_MS = { thread: 5_000, list: 15_000, badge: 60_000 } as const;

export const messagesApi = (): Promise<MessagesApi> => loadMessagesApi();

/** Every conversation (the list, newest first), with the restriction if there is one. */
export function useConversationsQuery({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: messagesKeys.conversations,
    queryFn: async () => (await messagesApi()).conversations('all'),
    refetchInterval: MESSAGES_POLL_MS.list,
    // Hidden tabs don't poll (TanStack's default); coming back refreshes.
    refetchIntervalInBackground: false,
    retry: 1,
    enabled,
  });
}

/** Archived conversations are listed separately by the API. */
export function useArchivedQuery({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [...messagesKeys.conversations, 'archived'] as const,
    queryFn: async () => (await messagesApi()).conversations('archived'),
    refetchInterval: MESSAGES_POLL_MS.list,
    retry: 1,
    enabled,
  });
}

/** Messages per page: the newest page here, older pages from "Load older messages". */
export const MESSAGES_PAGE_SIZE = 50;

/** The newest 50 messages of one conversation, checked every few seconds while open. */
export function useThreadQuery(id: string | null) {
  return useQuery({
    queryKey: messagesKeys.thread(id ?? ''),
    queryFn: async () => (await messagesApi()).messages(id ?? '', { limit: MESSAGES_PAGE_SIZE }),
    refetchInterval: MESSAGES_POLL_MS.thread,
    retry: 1,
    enabled: id !== null,
  });
}

/** Conversations with unread messages: the Messages badge in the app frame. */
export function useUnreadQuery() {
  return useQuery({
    queryKey: messagesKeys.unread,
    queryFn: async () => (await messagesApi()).unread(),
    refetchInterval: MESSAGES_POLL_MS.badge,
    retry: 1,
  });
}

/** A Messages error the screens explain in their own words. */
export type MessagesProblem =
  | { kind: 'restricted'; until: string | null }
  | { kind: 'notAllowed' }
  | { kind: 'rateLimited'; retryAt: string | null }
  | { kind: 'other' };

export function messagesProblemOf(error: unknown): MessagesProblem {
  if (!isApiError(error)) return { kind: 'other' };
  switch (error.code) {
    case MESSAGES_ERROR_CODES.restricted: {
      const until = error.meta.until;
      return { kind: 'restricted', until: typeof until === 'string' ? until : null };
    }
    case MESSAGES_ERROR_CODES.notAllowed:
      return { kind: 'notAllowed' };
    case MESSAGES_ERROR_CODES.rateLimited: {
      const retryAt = error.meta.retryAt;
      return { kind: 'rateLimited', retryAt: typeof retryAt === 'string' ? retryAt : null };
    }
    default:
      return { kind: 'other' };
  }
}

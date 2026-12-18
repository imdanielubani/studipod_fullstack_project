'use client';

import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';

import { COMMON_ERROR_CODES, isApiError } from '@/lib/api/api-error';
import { useIsRealtimeConnected, useRealtime, useRealtimeRestored } from '@/lib/realtime';

import { loadMessagesApi, MESSAGES_ERROR_CODES, type MessagesApi } from '../api';
import { useMessagesStore } from '../lib/messages-store';
import { loadThread, MESSAGES_PAGE_SIZE, oldestLoadedAt } from '../lib/thread-pages';

export const messagesKeys = {
  all: ['messages'] as const,
  conversations: ['messages', 'conversations'] as const,
  unread: ['messages', 'unread'] as const,
  thread: (id: string) => ['messages', 'thread', id] as const,
  /** Every conversation's messages (their Delivered and Seen ticks). */
  threads: ['messages', 'thread'] as const,
};

/** How often each part checks for new messages while the page is open and visible. */
export const MESSAGES_POLL_MS = { thread: 5_000, list: 15_000, badge: 60_000 } as const;

/**
 * While the chat socket is connected, events say when something changed, so polling is only
 * a safety net. When the socket is lost (or there is none) the faster checks come back.
 */
export const MESSAGES_LIVE_POLL_MS = { thread: 60_000, list: 60_000, badge: 60_000 } as const;

export type MessagesPollMs = { thread: number; list: number; badge: number };

export function messagesPollMs(isSocketConnected: boolean): MessagesPollMs {
  return isSocketConnected ? MESSAGES_LIVE_POLL_MS : MESSAGES_POLL_MS;
}

/** The poll intervals for the chat socket's current status. */
export function useMessagesPollMs(): MessagesPollMs {
  return messagesPollMs(useIsRealtimeConnected('/chat'));
}

export const messagesApi = (): Promise<MessagesApi> => loadMessagesApi();

/** Which list: every conversation, the archived ones or the message requests. */
export type ConversationsList = 'all' | 'archived' | 'requests';

/** One conversation list; the hooks add how often it is checked again. */
export function conversationsOptions(list: ConversationsList) {
  return queryOptions({
    queryKey:
      list === 'all'
        ? messagesKeys.conversations
        : ([...messagesKeys.conversations, list] as const),
    queryFn: async () => (await messagesApi()).conversations(list),
    retry: 1,
  });
}

/** Every conversation (the list, newest first), with the restriction if there is one. */
export function useConversationsQuery({ enabled = true }: { enabled?: boolean } = {}) {
  const pollMs = useMessagesPollMs();
  return useQuery({
    ...conversationsOptions('all'),
    refetchInterval: pollMs.list,
    // Hidden tabs don't poll (TanStack's default); coming back refreshes.
    refetchIntervalInBackground: false,
    enabled,
  });
}

/** Archived conversations are listed separately by the API. */
export function useArchivedQuery({ enabled = true }: { enabled?: boolean } = {}) {
  const pollMs = useMessagesPollMs();
  return useQuery({
    ...conversationsOptions('archived'),
    refetchInterval: pollMs.list,
    enabled,
  });
}

/** Message requests waiting for your answer: they show only under Requests. */
export function useRequestsQuery({ enabled = true }: { enabled?: boolean } = {}) {
  const pollMs = useMessagesPollMs();
  return useQuery({
    ...conversationsOptions('requests'),
    refetchInterval: pollMs.list,
    enabled,
  });
}

export { MESSAGES_PAGE_SIZE };

/**
 * One conversation's messages, checked every few seconds while open: the newest 50, and the
 * older pages already shown, so changes to older messages show too.
 */
export function threadOptions(id: string | null) {
  return queryOptions({
    queryKey: messagesKeys.thread(id ?? ''),
    queryFn: async () => {
      const conversation = useMessagesStore
        .getState()
        .conversations.find((entry) => entry.id === id);
      const since = conversation?.isLoaded ? oldestLoadedAt(conversation.items) : null;
      return loadThread(await messagesApi(), id ?? '', since);
    },
    retry: 1,
    enabled: id !== null,
  });
}

export function useThreadQuery(id: string | null) {
  const pollMs = useMessagesPollMs();
  return useQuery({ ...threadOptions(id), refetchInterval: pollMs.thread });
}

/** Conversations with unread messages: the Messages badge in the app frame. */
export function useUnreadQuery() {
  const pollMs = useMessagesPollMs();
  return useQuery({
    queryKey: messagesKeys.unread,
    queryFn: async () => (await messagesApi()).unread(),
    refetchInterval: pollMs.badge,
    retry: 1,
  });
}

/**
 * Loads again what a chat event says changed: the conversation's messages, the lists (last
 * message, unread, muted, archived, blocked) and the badge. Only queries on screen refetch.
 */
export function useMessagesRealtime() {
  const queryClient = useQueryClient();
  const refreshLists = () => {
    void queryClient.invalidateQueries({ queryKey: messagesKeys.conversations });
    void queryClient.invalidateQueries({ queryKey: messagesKeys.unread });
  };
  const refreshThread = (conversationId: string) =>
    void queryClient.invalidateQueries({ queryKey: messagesKeys.thread(conversationId) });

  useRealtime('message:created', ({ conversationId }) => {
    useMessagesStore.getState().stopTyping(conversationId);
    refreshThread(conversationId);
    refreshLists();
  });
  useRealtime('message:updated', ({ conversationId }) => {
    refreshThread(conversationId);
    void queryClient.invalidateQueries({ queryKey: messagesKeys.conversations });
  });
  useRealtime('conversation:updated', ({ conversationId }) => {
    refreshThread(conversationId);
    refreshLists();
    // A group chat changes with its group (members, roles, suspended): Groups refreshes too.
    void queryClient.invalidateQueries({ queryKey: ['groups'] });
  });
  // Someone came online or went offline, or changed who sees it: the list carries it. It
  // also comes when they turn read receipts on or off, which changes "Seen" in the open chat.
  useRealtime('presence:updated', () => {
    void queryClient.invalidateQueries({ queryKey: messagesKeys.conversations });
    void queryClient.invalidateQueries({ queryKey: messagesKeys.threads });
  });
  useRealtime('typing', ({ conversationId }) => {
    useMessagesStore.getState().showTyping(conversationId);
  });
  // Events missed while the socket was away: load everything Messages shows again.
  useRealtimeRestored('/chat', () => {
    void queryClient.invalidateQueries({ queryKey: messagesKeys.all });
  });
}

/** A Messages error the screens explain in their own words. */
export type MessagesProblem =
  | { kind: 'restricted'; until: string | null }
  | { kind: 'notAllowed' }
  | { kind: 'notEditable' }
  | { kind: 'rateLimited'; retryAt: string | null }
  /** 10 message requests in 24 hours. */
  | { kind: 'requestLimited'; retryAt: string | null }
  /** The request was answered meanwhile. */
  | { kind: 'noRequest' }
  | { kind: 'fileTooLarge' }
  | { kind: 'fileUnsupported' }
  /** A message request's one message can't be a file. */
  | { kind: 'fileNotAllowed' }
  | { kind: 'filesUnavailable' }
  /** The conversation or message is gone (deleted, or you left or were removed). */
  | { kind: 'notFound' }
  /** The server didn't accept what was sent (VALIDATION_FAILED). */
  | { kind: 'invalid' }
  | { kind: 'other' };

const retryAtOf = (meta: Record<string, unknown>): string | null =>
  typeof meta.retryAt === 'string' ? meta.retryAt : null;

export function messagesProblemOf(error: unknown): MessagesProblem {
  if (!isApiError(error)) return { kind: 'other' };
  switch (error.code) {
    case MESSAGES_ERROR_CODES.restricted: {
      const until = error.meta.until;
      return { kind: 'restricted', until: typeof until === 'string' ? until : null };
    }
    case MESSAGES_ERROR_CODES.notAllowed:
      return { kind: 'notAllowed' };
    case MESSAGES_ERROR_CODES.notEditable:
      return { kind: 'notEditable' };
    case MESSAGES_ERROR_CODES.rateLimited:
    // The global throttler (every endpoint) says the same thing, without a time.
    case COMMON_ERROR_CODES.rateLimited:
      return { kind: 'rateLimited', retryAt: retryAtOf(error.meta) };
    case MESSAGES_ERROR_CODES.requestLimited:
      return { kind: 'requestLimited', retryAt: retryAtOf(error.meta) };
    case MESSAGES_ERROR_CODES.noRequest:
      return { kind: 'noRequest' };
    case MESSAGES_ERROR_CODES.fileTooLarge:
    // Only a file makes a message big enough to pass the server's body limit.
    case COMMON_ERROR_CODES.payloadTooLarge:
      return { kind: 'fileTooLarge' };
    case MESSAGES_ERROR_CODES.fileUnsupported:
      return { kind: 'fileUnsupported' };
    case MESSAGES_ERROR_CODES.fileNotAllowed:
      return { kind: 'fileNotAllowed' };
    case MESSAGES_ERROR_CODES.filesUnavailable:
      return { kind: 'filesUnavailable' };
    case MESSAGES_ERROR_CODES.notFound:
      return { kind: 'notFound' };
    case COMMON_ERROR_CODES.validationFailed:
      return { kind: 'invalid' };
    default:
      return { kind: 'other' };
  }
}

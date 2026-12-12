'use client';

import { useEffect, useMemo } from 'react';

import { useBlockedUsers } from '@/features/matching/hooks/use-partners';

import { messagesSource, type ConversationsPage } from '../api';
import {
  useArchivedQuery,
  useConversationsQuery,
  useMessagesRealtime,
  useRequestsQuery,
  useThreadQuery,
  useUnreadQuery,
} from '../hooks/use-messages';
import { useMessagesStore } from '../lib/messages-store';

/** With the built-in sample there is nothing to load: the syncs do nothing. */
const IS_SAMPLE = messagesSource() === 'sample';

/** Whether Messages shows the API's conversations (not the sample, not a `?preview=`). */
export function isLiveMessages(preview: string): boolean {
  return !IS_SAMPLE && preview === 'default';
}

/**
 * Mounted once by the app frame: the Messages badge counts the conversations with unread
 * messages, checked every minute (and whenever Messages loads its list). Chat events from the
 * socket load the changed parts again straight away.
 */
export function MessagesBadgeSync() {
  return IS_SAMPLE ? null : <LiveMessagesBadgeSync />;
}

function LiveMessagesBadgeSync() {
  useMessagesRealtime();
  const { data } = useUnreadQuery();
  useEffect(() => {
    if (data !== undefined) useMessagesStore.getState().setUnreadTotal(data);
  }, [data]);
  return null;
}

/** The list for every tab: the API lists archived conversations and requests on their own. */
function combine(all: ConversationsPage, ...others: (ConversationsPage | undefined)[]) {
  const ids = new Set(all.items.map((item) => item.id));
  const extra = others
    .flatMap((page) => page?.items ?? [])
    .filter((item) => (ids.has(item.id) ? false : (ids.add(item.id), true)));
  return { ...all, items: [...all.items, ...extra] };
}

/**
 * Keeps the Messages store in step with the API: the conversations and message requests
 * (every 15 seconds), who
 * you blocked (for Unblock), and the open conversation's messages (every 5 seconds). While
 * the chat socket is connected both are checked once a minute and events do the rest.
 */
export function MessagesSync({ conversationId }: { conversationId: string | null }) {
  const all = useConversationsQuery();
  const archived = useArchivedQuery();
  const requests = useRequestsQuery();
  const blocks = useBlockedUsers();
  const blockedIds = useMemo(
    () => new Set((blocks.data ?? []).map((entry) => entry.userId)),
    [blocks.data],
  );

  useEffect(() => {
    useMessagesStore.getState().startLive();
  }, []);

  useEffect(() => {
    const store = useMessagesStore.getState();
    if (all.data) {
      store.hydrateList(combine(all.data, archived.data, requests.data), blockedIds);
      return;
    }
    if (all.isError) store.setLiveStatus('error');
    // dataUpdatedAt: an unchanged answer after Try again still ends the loading state.
  }, [all.data, all.dataUpdatedAt, all.isError, archived.data, requests.data, blockedIds]);

  return conversationId ? <ThreadSync conversationId={conversationId} /> : null;
}

function ThreadSync({ conversationId }: { conversationId: string }) {
  const thread = useThreadQuery(conversationId);
  const isListed = useMessagesStore((state) =>
    state.conversations.some((entry) => entry.id === conversationId),
  );
  useEffect(() => {
    if (thread.data && isListed) {
      useMessagesStore.getState().hydrateThread(conversationId, thread.data);
    }
  }, [conversationId, thread.data, isListed]);
  return null;
}

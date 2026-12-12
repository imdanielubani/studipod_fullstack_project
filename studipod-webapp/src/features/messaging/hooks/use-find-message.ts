'use client';

import { useEffect, useRef } from 'react';

import type { Conversation } from '../lib/sample-messages';
import type { LiveMessages } from './use-live-messages';

/** A search result further back than this many older pages isn't looked for. */
export const FIND_MESSAGE_MAX_PAGES = 20;

/**
 * A search result (or the message a reply quotes) can be older than the messages loaded: older pages are loaded, one at a
 * time, until it shows (or there are no more). Returns whether it is in the thread now.
 */
export function useFindMessage(
  conversation: Conversation,
  messageId: string | null,
  live: LiveMessages,
  isLive: boolean,
): boolean {
  const isShown = messageId !== null && conversation.items.some((item) => item.id === messageId);
  const pages = useRef(0);
  const lookingFor = useRef<string | null>(null);
  const isLoading = useRef(false);
  const { id, isLoaded, hasOlder } = conversation;
  const count = conversation.items.length;

  useEffect(() => {
    if (!isLive || !messageId || isShown || !isLoaded || !hasOlder) return;
    // Each message looked for (a search result, a reply's quote) gets its own pages.
    if (lookingFor.current !== messageId) {
      lookingFor.current = messageId;
      pages.current = 0;
    }
    if (isLoading.current || pages.current >= FIND_MESSAGE_MAX_PAGES) return;
    pages.current += 1;
    isLoading.current = true;
    void live.loadOlder(id).finally(() => {
      isLoading.current = false;
    });
  }, [isLive, messageId, isShown, isLoaded, hasOlder, count, id, live]);

  return isShown;
}

'use client';

import { useCallback, useRef } from 'react';

import { CLIENT_TYPING_EVENT, sendRealtime } from '@/lib/realtime';

/** The gateway passes on at most one "typing" every 2 s per conversation; sending more is waste. */
export const TYPING_SIGNAL_MS = 2_000;

/**
 * Tells the other person "… is typing" while the draft changes: at most every 2 seconds, only
 * for a live one-to-one conversation you can write in, and only while the chat socket is
 * connected (nothing is queued).
 */
export function useTypingSignal(conversationId: string, isEnabled: boolean) {
  const lastSentAt = useRef(0);
  return useCallback(
    (draft: string) => {
      if (!isEnabled || draft.trim() === '') return;
      const now = Date.now();
      if (now - lastSentAt.current < TYPING_SIGNAL_MS) return;
      lastSentAt.current = now;
      sendRealtime('/chat', CLIENT_TYPING_EVENT, { conversationId });
    },
    [conversationId, isEnabled],
  );
}

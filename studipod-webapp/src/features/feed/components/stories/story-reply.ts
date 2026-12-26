'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { loadMessagesApi } from '@/features/messaging/api';
import { messagesKeys } from '@/features/messaging/hooks/use-messages';

import type { ApiStory } from '../../api/stories';

/** The reply field rides the keyboard; the hook lives with the other keyboard helpers. */
export { useKeyboardInset } from '@/hooks/use-visual-viewport';

/** Quick reactions under a partner's story: tapping one sends it as the reply. */
export const STORY_REACTIONS = ['❤️', '😂', '😮', '👏', '🔥', '🙌'] as const;

/**
 * Sends a reply to a partner's story as a direct message, like Instagram: a message in your
 * one-to-one chat with them carrying the story's preview.
 */
export async function sendStoryReply(story: ApiStory, text: string): Promise<string> {
  const api = await loadMessagesApi();
  return (await api.replyToStory(story.id, text)).conversationId;
}

/** Sends a story reply, then loads Messages again so the chat shows it. */
export function useSendStoryReply() {
  const client = useQueryClient();
  return useCallback(
    async (story: ApiStory, ownerId: string, text: string) => {
      const conversationId = await sendStoryReply(story, text);
      void client.invalidateQueries({ queryKey: messagesKeys.all });
      return conversationId;
    },
    [client],
  );
}

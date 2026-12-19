'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { loadMessagesApi, messagesSource, type StoryReplyView } from '@/features/messaging/api';
import { messagesKeys } from '@/features/messaging/hooks/use-messages';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';

import { isFeedLive } from '../../api';
import type { ApiStory } from '../../api/stories';
import { sampleChatId } from '../profile/profile-data';

/** The reply field rides the keyboard; the hook lives with the other keyboard helpers. */
export { useKeyboardInset } from '@/hooks/use-visual-viewport';

/** Quick reactions under a partner's story: tapping one sends it as the reply. */
export const STORY_REACTIONS = ['❤️', '😂', '😮', '👏', '🔥', '🙌'] as const;

/** The preview a sample reply carries (the API draws its own). */
function samplePreview(story: ApiStory, ownerId: string): StoryReplyView {
  return {
    id: story.id,
    isAvailable: true,
    kind: story.kind,
    imageUrl: story.kind === 'photo' ? story.url : story.posterUrl,
    ownerId,
    expiresAt: story.expiresAt,
  };
}

/**
 * Sends a reply to a partner's story as a direct message, like Instagram: with the API it is
 * a message in your one-to-one chat with them carrying the story's preview. On the sample it
 * goes to your sample chat with them (the mock Messages API, or the sample's own store).
 */
export async function sendStoryReply(
  story: ApiStory,
  ownerId: string,
  text: string,
): Promise<string> {
  if (isFeedLive()) {
    const api = await loadMessagesApi();
    return (await api.replyToStory(story.id, text)).conversationId;
  }
  const chatId = sampleChatId(ownerId);
  if (!chatId) throw new Error('No sample chat with this person.');
  const preview = samplePreview(story, ownerId);
  if (messagesSource() === 'mock') {
    const api = await loadMessagesApi();
    return (await api.replyToStory(story.id, text, { partnerId: chatId, preview })).conversationId;
  }
  useMessagesStore.getState().send(chatId, text, { isOffline: false, story: preview });
  return chatId;
}

/** Sends a story reply, then loads Messages again so the chat shows it. */
export function useSendStoryReply() {
  const client = useQueryClient();
  return useCallback(
    async (story: ApiStory, ownerId: string, text: string) => {
      const conversationId = await sendStoryReply(story, ownerId, text);
      void client.invalidateQueries({ queryKey: messagesKeys.all });
      return conversationId;
    },
    [client],
  );
}

'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { loadMessagesApi, messagesSource, type StoryReplyView } from '@/features/messaging/api';
import { messagesKeys } from '@/features/messaging/hooks/use-messages';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';

import { isFeedLive } from '../../api';
import type { ApiStory } from '../../api/stories';
import { sampleChatId } from '../profile/profile-data';

/** Quick reactions under a partner's story: tapping one sends it as the reply. */
export const STORY_REACTIONS = ['❤️', '😂', '😮', '👏', '🔥', '🙌'] as const;

/** Below this many pixels covered, the visual viewport moved for another reason. */
const KEYBOARD_MIN_PX = 80;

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

/** The layout viewport's height: what the story fills, whatever the keyboard does. */
function layoutHeight(): number {
  return document.documentElement.clientHeight || window.innerHeight;
}

/**
 * How many pixels of the screen the on-screen keyboard covers, from window.visualViewport
 * (0 without a keyboard, or where the browser has no visual viewport). The reply field moves
 * up by this much and sits on the keyboard; the story behind stays where it is.
 */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const update = () => {
      const covered = layoutHeight() - (viewport.height + viewport.offsetTop);
      setInset(covered >= KEYBOARD_MIN_PX ? Math.round(covered) : 0);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);
  return inset;
}

'use client';

import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';

import { loadMessagesApi, type ConversationView } from '@/features/messaging/api';
import { messagesKeys } from '@/features/messaging/hooks/use-messages';

import { apiId, toneFor } from '../../api/adapt';
import { isFeedLive } from '../../api';
import type { FeedTarget } from '../../lib/feed-ui-store';
import type { FeedTone } from '../../lib/types';

/**
 * Where a post, reel or profile can be sent with the API: your chats you can write in. Study
 * partners come first (A to Z), then your study groups. Message requests, blocked people,
 * suspended groups and chats you can't write in are left out.
 */
export type ShareChat = {
  /** The conversation id. */
  id: string;
  kind: 'partner' | 'group';
  name: string;
  /** The partner's profession, or the group's member count. */
  profession: string | null;
  memberCount: number;
  initials: string;
  tone: FeedTone;
  /** The partner's profile photo; null for groups and people without one. */
  photoUrl: string | null;
  /** The partner's user id (they aren't offered their own post). */
  personId: string | null;
};

export const shareChatsKey = [...messagesKeys.conversations, 'share'] as const;

export function toShareChats(views: readonly ConversationView[]): ShareChat[] {
  const chats = views.flatMap((view): ShareChat[] => {
    if (!view.canMessage || view.request) return [];
    if (view.kind === 'group' && view.group && view.group.status === 'active') {
      return [
        {
          id: view.id,
          kind: 'group',
          name: view.group.name,
          profession: null,
          memberCount: view.group.memberCount,
          initials: view.group.initials,
          tone: toneFor(view.group.id),
          photoUrl: null,
          personId: null,
        },
      ];
    }
    if (view.kind === 'direct' && view.partner) {
      return [
        {
          id: view.id,
          kind: 'partner',
          name: view.partner.fullName,
          profession: view.partner.profession,
          memberCount: 0,
          initials: view.partner.initials,
          tone: toneFor(view.partner.id),
          photoUrl: view.partner.avatarUrl,
          personId: view.partner.id,
        },
      ];
    }
    return [];
  });
  const byName = (a: ShareChat, b: ShareChat) => a.name.localeCompare(b.name);
  return [
    ...chats.filter((chat) => chat.kind === 'partner').sort(byName),
    ...chats.filter((chat) => chat.kind === 'group').sort(byName),
  ];
}

/** Your chats for the share overlay (live only; the sample keeps its own list). */
export function shareChatsOptions(isOpen = true) {
  return queryOptions({
    queryKey: shareChatsKey,
    queryFn: async () => toShareChats((await (await loadMessagesApi()).conversations('all')).items),
    enabled: isOpen && isFeedLive(),
    staleTime: 30_000,
  });
}

export function useShareChats(isOpen: boolean) {
  return useQuery(shareChatsOptions(isOpen));
}

export type ShareResult = { sent: ShareChat[]; failed: ShareChat[] };

/**
 * Sends the post, reel or profile to each chat as a card, with the note (if any) as its text.
 * Chats are sent to one at a time so the per-minute limit isn't hit at once.
 */
export async function sendToChats(
  target: FeedTarget,
  chats: readonly ShareChat[],
  note: string,
  queryClient?: QueryClient,
): Promise<ShareResult> {
  const api = await loadMessagesApi();
  const words = note.trim();
  const sent: ShareChat[] = [];
  const failed: ShareChat[] = [];
  const card =
    target.type === 'profile' ? { sharedProfileId: apiId(target.id) } : { sharedPostId: target.id };
  for (const chat of chats) {
    try {
      await api.send(chat.id, words, card);
      sent.push(chat);
    } catch {
      failed.push(chat);
    }
  }
  if (sent.length > 0) {
    await queryClient?.invalidateQueries({ queryKey: messagesKeys.all });
  }
  return { sent, failed };
}

'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { loadGroupsApi } from '@/features/groups/api';
import { groupsKeys } from '@/features/groups/hooks/use-groups';

import type { MentionCandidate } from '../lib/mentions';
import type { Conversation } from '../lib/message-model';

const NONE: readonly MentionCandidate[] = [];
const STALE_MS = 30_000;

/**
 * Who you can @mention in a group chat: its members but you, by full name, owner and
 * moderators first, from the group's members in the Groups API (shared with Group info).
 * One-to-one chats: nobody.
 */
export function useMentionCandidates(conversation: Conversation): readonly MentionCandidate[] {
  const groupId = conversation.kind === 'group' ? conversation.group?.groupId : undefined;
  const { data } = useQuery({
    queryKey: groupsKeys.detail(groupId ?? ''),
    queryFn: async () => (await loadGroupsApi()).detail(groupId ?? ''),
    enabled: groupId !== undefined,
    staleTime: STALE_MS,
    retry: false,
  });

  return useMemo(() => {
    if (!groupId || !data) return NONE;
    return data.members
      .filter((member) => !member.isMe)
      .map((member) => ({
        id: member.id,
        name: member.fullName,
        initials: member.initials,
        avatarUrl: member.avatarUrl,
      }));
  }, [groupId, data]);
}

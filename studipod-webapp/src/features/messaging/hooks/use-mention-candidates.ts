'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { loadGroupsApi } from '@/features/groups/api';
import { groupsKeys } from '@/features/groups/hooks/use-groups';

import type { MentionCandidate } from '../lib/mentions';
import { personOf, type Conversation } from '../lib/sample-messages';

const NONE: readonly MentionCandidate[] = [];
const STALE_MS = 30_000;

/**
 * Who you can @mention in a group chat: its members but you, by full name, owner and
 * moderators first. Live chats use the group's members from the Groups API (shared with
 * Group info); the sample uses its own group. One-to-one chats: nobody.
 */
export function useMentionCandidates(
  conversation: Conversation,
  isLive: boolean,
): readonly MentionCandidate[] {
  const groupId = isLive && conversation.kind === 'group' ? conversation.group?.groupId : undefined;
  const { data } = useQuery({
    queryKey: groupsKeys.detail(groupId ?? ''),
    queryFn: async () => (await loadGroupsApi()).detail(groupId ?? ''),
    enabled: groupId !== undefined,
    staleTime: STALE_MS,
    retry: false,
  });
  const sampleGroup = !isLive && conversation.kind === 'group' ? conversation.group : undefined;

  return useMemo(() => {
    if (sampleGroup) {
      return sampleGroup.memberIds
        .map((id) => personOf(id))
        .filter((person) => person.name !== '')
        .map((person) => ({ id: person.id, name: person.name, initials: person.initials }));
    }
    if (!groupId || !data) return NONE;
    return data.members
      .filter((member) => !member.isMe)
      .map((member) => ({
        id: member.id,
        name: member.fullName,
        initials: member.initials,
        avatarUrl: member.avatarUrl,
      }));
  }, [sampleGroup, groupId, data]);
}

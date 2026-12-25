'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { GroupDetail, GroupListQuery, GroupsApi } from './contract';
import { loadGroupsApi } from './index';

/** Query keys for the study group screens. */
export const groupsKeys = {
  all: ['groups'] as const,
  summary: () => [...groupsKeys.all, 'summary'] as const,
  lists: () => [...groupsKeys.all, 'list'] as const,
  list: (query: GroupListQuery) => [...groupsKeys.lists(), query] as const,
  group: (id: string) => [...groupsKeys.all, 'group', id] as const,
};

/** The sidebar badge refreshes every minute; the /admin socket updates it sooner. */
const SUMMARY_REFRESH_MS = 60_000;

export const useGroupsSummary = ({ enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({
    queryKey: groupsKeys.summary(),
    queryFn: async () => (await loadGroupsApi()).getSummary(),
    enabled,
    refetchInterval: SUMMARY_REFRESH_MS,
  });

/** One page of groups. The previous page stays on screen while the next one loads. */
export const useGroupList = (query: GroupListQuery, enabled = true) =>
  useQuery({
    queryKey: groupsKeys.list(query),
    queryFn: async () => (await loadGroupsApi()).listGroups(query),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useGroup = (id: string, enabled = true) =>
  useQuery({
    queryKey: groupsKeys.group(id),
    queryFn: async () => (await loadGroupsApi()).getGroup(id),
    enabled,
  });

export type ResolveGroupReport = { groupId: string; reportId: string; note: string };

/** What an administrator can change, with the reason the audit log keeps. */
export type GroupChange =
  | { kind: 'suspend' | 'restore' | 'delete'; groupId: string; reason: string }
  | { kind: 'removeMember' | 'transfer'; groupId: string; userId: string; reason: string };

function run(api: GroupsApi, change: GroupChange): Promise<GroupDetail> {
  switch (change.kind) {
    case 'suspend':
      return api.suspend(change.groupId, change.reason);
    case 'restore':
      return api.restore(change.groupId, change.reason);
    case 'delete':
      return api.deleteGroup(change.groupId, change.reason);
    case 'removeMember':
      return api.removeMember(change.groupId, change.userId, change.reason);
    case 'transfer':
      return api.transfer(change.groupId, change.userId, change.reason);
  }
}

/**
 * Every change returns the group as it is now: the page shows it straight away and the
 * lists and counts refresh. Dashboard numbers refresh too (study groups KPI).
 */
export function useChangeGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (change: GroupChange) => run(await loadGroupsApi(), change),
    onSuccess: (detail) => {
      queryClient.setQueryData(groupsKeys.group(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: groupsKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

/**
 * Resolves a report about the group with a note. The group reloads afterwards (the API may
 * answer without a body), and so do the lists, whose open report counts change.
 */
export function useResolveGroupReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ groupId, reportId, note }: ResolveGroupReport) =>
      (await loadGroupsApi()).resolveReport(groupId, reportId, note),
    onSuccess: (_result, { groupId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: groupsKeys.group(groupId) }),
        queryClient.invalidateQueries({ queryKey: groupsKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: groupsKeys.summary() }),
      ]),
  });
}

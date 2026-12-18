'use client';

import {
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  loadGroupsApi,
  type AssignableRole,
  type GroupChange,
  type GroupDetail,
  type GroupReport,
  type NewGroup,
} from '../api';

export const groupsKeys = {
  all: ['groups'] as const,
  mine: ['groups', 'mine'] as const,
  invitations: ['groups', 'invitations'] as const,
  discover: (examId: string | null) => ['groups', 'discover', examId] as const,
  /** Home's list: Discover with the candidate's own groups first. */
  discoverWithJoined: ['groups', 'discover-with-joined'] as const,
  detail: (id: string) => ['groups', 'detail', id] as const,
};

/** The Messages conversation list: group chats appear and disappear with membership. */
const MESSAGES_KEY = ['messages'] as const;

const STALE_MS = 30_000;
const api = () => loadGroupsApi();

/** My groups, whether I can create one (and why not) and how many invitations wait. */
export function myGroupsOptions() {
  return queryOptions({
    queryKey: groupsKeys.mine,
    queryFn: async () => (await api()).mine(),
    staleTime: STALE_MS,
    retry: 1,
  });
}

export function useMyGroups() {
  return useQuery(myGroupsOptions());
}

export function useGroupInvitations() {
  return useQuery({
    queryKey: groupsKeys.invitations,
    queryFn: async () => (await api()).invitations(),
    staleTime: STALE_MS,
    retry: 1,
  });
}

/** Open groups for one exam (or all of mine), 20 a page with Show more. */
export function useDiscoverGroups(examId: string | null, enabled = true) {
  return useInfiniteQuery({
    queryKey: groupsKeys.discover(examId),
    queryFn: async ({ pageParam }) =>
      (await api()).discover({ ...(examId ? { examId } : {}), page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
    retry: 1,
    enabled,
  });
}

/**
 * Home › Study groups: the first Discover page over all of my exams with the groups I am in
 * first (`includeJoined`), so a group stays listed, as Open, after joining and after a reload.
 */
export function homeGroupsOptions() {
  return queryOptions({
    queryKey: groupsKeys.discoverWithJoined,
    queryFn: async () => (await api()).discover({ includeJoined: true }),
    staleTime: STALE_MS,
    retry: 1,
  });
}

export function useHomeGroups() {
  return useQuery(homeGroupsOptions());
}

export function groupOptions(id: string) {
  return queryOptions({
    queryKey: groupsKeys.detail(id),
    queryFn: async () => (await api()).detail(id),
    staleTime: STALE_MS,
    // A 404 won't change on retry.
    retry: (count, error) =>
      count < 1 && !(error instanceof Error && 'status' in error && error.status === 404),
  });
}

export function useGroup(id: string) {
  return useQuery(groupOptions(id));
}

/**
 * After any change: the group's page gets the answer at once, then every Groups list and
 * the Messages conversations load again (a group chat may have appeared or gone).
 */
function useSettled() {
  const queryClient = useQueryClient();
  return {
    put: (group: GroupDetail) => queryClient.setQueryData(groupsKeys.detail(group.id), group),
    drop: (id: string) => queryClient.removeQueries({ queryKey: groupsKeys.detail(id) }),
    refresh: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: groupsKeys.all }),
        queryClient.invalidateQueries({ queryKey: MESSAGES_KEY }),
      ]);
    },
  };
}

/** A mutation whose answer is the group as it is now. */
function useGroupChange<T>(run: (input: T) => Promise<GroupDetail>) {
  const settled = useSettled();
  return useMutation({
    mutationFn: run,
    onSuccess: (group) => settled.put(group),
    onSettled: () => settled.refresh(),
  });
}

export function useCreateGroup() {
  return useGroupChange(async (group: NewGroup) => (await api()).create(group));
}

export function useUpdateGroup(id: string) {
  return useGroupChange(async (change: GroupChange) => (await api()).update(id, change));
}

export function useJoinGroup() {
  return useGroupChange(async (id: string) => (await api()).join(id));
}

export function useAcceptInvitation() {
  return useGroupChange(async (invitationId: string) => (await api()).accept(invitationId));
}

export function useChangeRole(id: string) {
  return useGroupChange(async ({ userId, role }: { userId: string; role: AssignableRole }) =>
    (await api()).changeRole(id, userId, role),
  );
}

export function useTransferGroup(id: string) {
  return useGroupChange(async (userId: string) => (await api()).transfer(id, userId));
}

/** A change with no body in the answer: everything shown loads again. */
function useGroupAction<T, R>(run: (input: T) => Promise<R>, dropId?: string) {
  const settled = useSettled();
  return useMutation({
    mutationFn: run,
    onSuccess: () => {
      if (dropId) settled.drop(dropId);
    },
    onSettled: () => settled.refresh(),
  });
}

export function useDeclineInvitation() {
  return useGroupAction(async (invitationId: string) => (await api()).decline(invitationId));
}

export function useLeaveGroup() {
  return useGroupAction(async (id: string) => (await api()).leave(id));
}

export function useDeleteGroup(id: string) {
  return useGroupAction(async (_: void) => (await api()).remove(id), id);
}

export function useInvitePartners(id: string) {
  return useGroupAction(async (userIds: readonly string[]) => (await api()).invite(id, userIds));
}

export function useCancelInvitation(id: string) {
  return useGroupAction(async (invitationId: string) =>
    (await api()).cancelInvitation(id, invitationId),
  );
}

export function useRemoveMember(id: string) {
  return useGroupAction(async (userId: string) => (await api()).removeMember(id, userId));
}

/** Report group; with `alsoLeave` the candidate leaves it too, so everything loads again. */
export function useReportGroup() {
  return useGroupAction(async ({ id, report }: { id: string; report: GroupReport }) =>
    (await api()).report(id, report),
  );
}

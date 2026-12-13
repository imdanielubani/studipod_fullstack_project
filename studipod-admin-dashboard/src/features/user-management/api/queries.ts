'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';

import type { ChangePlanInput, StartActionInput, UserListQuery, UsersApi } from './contract';
import { loadUsersApi } from './index';

/** Query keys for the user screens. */
export const usersKeys = {
  all: ['users'] as const,
  lists: () => [...usersKeys.all, 'list'] as const,
  list: (query: UserListQuery) => [...usersKeys.lists(), query] as const,
  filterOptions: () => [...usersKeys.all, 'filter-options'] as const,
  deactivationRequests: () => [...usersKeys.all, 'deactivation-requests'] as const,
  user: (id: string) => [...usersKeys.all, 'user', id] as const,
};

function useUsersQuery<T>(queryKey: QueryKey, run: (api: UsersApi) => Promise<T>, enabled = true) {
  return useQuery({ queryKey, queryFn: async () => run(await loadUsersApi()), enabled });
}

/** One page of users. The previous page stays on screen while the next one loads. */
export const useUserList = (query: UserListQuery) =>
  useQuery({
    queryKey: usersKeys.list(query),
    queryFn: async () => (await loadUsersApi()).listUsers(query),
    placeholderData: keepPreviousData,
  });
export const useUserFilterOptions = (enabled = true) =>
  useUsersQuery(usersKeys.filterOptions(), (api) => api.filterOptions(), enabled);
export const useDeactivationRequests = (enabled = true) =>
  useUsersQuery(usersKeys.deactivationRequests(), (api) => api.deactivationRequests(), enabled);
export const useUserProfile = (id: string) =>
  useUsersQuery(usersKeys.user(id), (api) => api.getUser(id));

/** Step 1 of a sensitive action: emails the administrator a code. Changes nothing yet. */
export const useStartUserAction = () =>
  useMutation({
    mutationFn: async ({ userId, ...input }: { userId: string } & StartActionInput) =>
      (await loadUsersApi()).startAction(userId, input),
  });

export const useResendActionCode = () =>
  useMutation({
    mutationFn: async (challengeId: string) => (await loadUsersApi()).resendCode(challengeId),
  });

/** Every list, count and profile a change to one user can affect. */
function useRefreshUsers() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: usersKeys.all });
}

/** Step 2: the emailed code makes the change. */
export const useConfirmUserAction = () => {
  const refresh = useRefreshUsers();
  return useMutation({
    mutationFn: async ({ challengeId, code }: { challengeId: string; code: string }) =>
      (await loadUsersApi()).confirmAction(challengeId, code),
    onSuccess: () => refresh(),
  });
};

export const useHideContact = () => {
  const refresh = useRefreshUsers();
  return useMutation({
    mutationFn: async (userId: string) => (await loadUsersApi()).hideContact(userId),
    onSettled: () => refresh(),
  });
};

export const useDeclineDeactivation = () => {
  const refresh = useRefreshUsers();
  return useMutation({
    mutationFn: async ({ userId, message }: { userId: string; message: string }) =>
      (await loadUsersApi()).declineDeactivation(userId, message),
    onSettled: () => refresh(),
  });
};

/** Free or Plus, with a reason. Refreshes the profile and every list (plan filter, rows). */
export const useChangePlan = () => {
  const refresh = useRefreshUsers();
  return useMutation({
    mutationFn: async ({ userId, ...input }: { userId: string } & ChangePlanInput) =>
      (await loadUsersApi()).changePlan(userId, input),
    onSuccess: () => refresh(),
  });
};

'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type {
  AdministratorChange,
  AdministratorListQuery,
  InviteInput,
  TeamConfirmResult,
} from './contract';
import { loadAdministratorsApi } from './index';

/** Query keys for the admin users screens. */
export const administratorsKeys = {
  all: ['administrators'] as const,
  lists: () => [...administratorsKeys.all, 'list'] as const,
  list: (query: AdministratorListQuery) => [...administratorsKeys.lists(), query] as const,
  administrator: (id: string) => [...administratorsKeys.all, 'administrator', id] as const,
};

/** Roles share the team: a confirmed change can move people between roles. */
const ROLES_KEY = ['roles'] as const;

export const useAdministratorList = (query: AdministratorListQuery, enabled = true) =>
  useQuery({
    queryKey: administratorsKeys.list(query),
    queryFn: async () => (await loadAdministratorsApi()).listAdministrators(query),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useAdministrator = (id: string, enabled = true) =>
  useQuery({
    queryKey: administratorsKeys.administrator(id),
    queryFn: async () => (await loadAdministratorsApi()).getAdministrator(id),
    enabled,
  });

/** Step 1 of an invitation: emails the acting administrator a code. */
export function useInviteAdministrator() {
  return useMutation({
    mutationFn: async (input: InviteInput) => (await loadAdministratorsApi()).invite(input),
  });
}

/** Step 1 of a role change, suspension, reactivation or removal: emails a code. */
export function useChangeAdministrator() {
  return useMutation({
    mutationFn: async (change: AdministratorChange) =>
      (await loadAdministratorsApi()).change(change),
  });
}

/** Refreshes everything a confirmed team change can touch. */
function useRefreshTeam() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: administratorsKeys.all }),
      queryClient.invalidateQueries({ queryKey: ROLES_KEY }),
    ]);
}

/** Step 2 of every sensitive team change: the emailed code. */
export function useConfirmTeamChallenge() {
  const refresh = useRefreshTeam();
  return useMutation({
    mutationFn: async ({ challengeId, code }: { challengeId: string; code: string }) =>
      (await loadAdministratorsApi()).confirmChallenge(challengeId, code),
    onSuccess: (_result: TeamConfirmResult) => refresh(),
  });
}

export function useResendTeamChallenge() {
  return useMutation({
    mutationFn: async (challengeId: string) =>
      (await loadAdministratorsApi()).resendChallenge(challengeId),
  });
}

export function useResendInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await loadAdministratorsApi()).resendInvite(id),
    onSuccess: (detail) => {
      queryClient.setQueryData(administratorsKeys.administrator(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: administratorsKeys.lists() });
    },
  });
}

export function useRevokeInvite() {
  const refresh = useRefreshTeam();
  return useMutation({
    mutationFn: async (id: string) => (await loadAdministratorsApi()).revokeInvite(id),
    onSuccess: () => refresh(),
  });
}

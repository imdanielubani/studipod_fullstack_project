'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { loadDeactivationApi, type NewDeactivationRequest } from '../api';

export const deactivationKey = ['settings', 'deactivation'] as const;

/** Whether the candidate has asked to delete the account, and StudiPod's answer. */
export function useDeactivation() {
  return useQuery({
    queryKey: deactivationKey,
    queryFn: async () => (await loadDeactivationApi()).current(),
    retry: 1,
  });
}

export function useRequestDeactivation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewDeactivationRequest) =>
      (await loadDeactivationApi()).request(input),
    onSuccess: (request) => queryClient.setQueryData(deactivationKey, request),
  });
}

export function useCancelDeactivation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => (await loadDeactivationApi()).cancel(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: deactivationKey }),
  });
}

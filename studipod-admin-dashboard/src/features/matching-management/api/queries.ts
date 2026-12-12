'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ActivityQuery, CheckInput, MatchingSettings, RequestLogQuery } from './contract';
import { loadMatchingApi } from './index';

/** Query keys for the matching screens. */
export const matchingKeys = {
  all: ['matching'] as const,
  settings: () => [...matchingKeys.all, 'settings'] as const,
  activity: (query: ActivityQuery) => [...matchingKeys.all, 'activity', query] as const,
  requests: (query: RequestLogQuery) => [...matchingKeys.all, 'requests', query] as const,
  user: (id: string) => [...matchingKeys.all, 'user', id] as const,
  candidates: (term: string) => [...matchingKeys.all, 'candidates', term] as const,
};

const api = loadMatchingApi;

export const useMatchingSettings = () =>
  useQuery({
    queryKey: matchingKeys.settings(),
    queryFn: async () => (await api()).getSettings(),
  });

export const useSaveMatchingSettings = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (settings: MatchingSettings) => (await api()).saveSettings(settings),
    onSuccess: (result) => queryClient.setQueryData(matchingKeys.settings(), result),
  });
};

export const useMatchCheck = () =>
  useMutation({ mutationFn: async (input: CheckInput) => (await api()).check(input) });

/** Activity for a period; waits (no request) while a custom range is still incomplete. */
export const useMatchingActivity = (query: ActivityQuery | null) =>
  useQuery({
    queryKey: matchingKeys.activity(query ?? { period: 'custom' }),
    queryFn: async () => (await api()).getActivity(query ?? { period: 'custom' }),
    enabled: query !== null,
    placeholderData: keepPreviousData,
  });

export const useRequestLog = (query: RequestLogQuery) =>
  useQuery({
    queryKey: matchingKeys.requests(query),
    queryFn: async () => (await api()).listRequests(query),
    placeholderData: keepPreviousData,
  });

export const useExportRequests = () =>
  useMutation({
    mutationFn: async (query: Omit<RequestLogQuery, 'page'>) => (await api()).exportRequests(query),
  });

export const useUserMatching = (id: string, enabled = true) =>
  useQuery({
    queryKey: matchingKeys.user(id),
    queryFn: async () => (await api()).getUserMatching(id),
    enabled,
  });

/** Candidates whose name or email matches; nothing until two characters are typed. */
export const useCandidateSearch = (term: string) =>
  useQuery({
    queryKey: matchingKeys.candidates(term.trim()),
    queryFn: async () => (await api()).searchCandidates(term),
    enabled: term.trim().length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

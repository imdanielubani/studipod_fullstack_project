'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type {
  ActivityQuery,
  AdminSessionDetail,
  BookingSettings,
  DisputeQuery,
  ResolveInput,
  RestrictInput,
  SessionListQuery,
} from './contract';
import { loadBookingsApi } from './index';

/** Query keys for the booking screens. */
export const bookingKeys = {
  all: ['bookings'] as const,
  summary: (query: ActivityQuery) => [...bookingKeys.all, 'summary', query] as const,
  sessions: () => [...bookingKeys.all, 'sessions'] as const,
  sessionList: (query: SessionListQuery) => [...bookingKeys.sessions(), 'list', query] as const,
  session: (id: string) => [...bookingKeys.sessions(), 'detail', id] as const,
  problems: () => [...bookingKeys.all, 'problems'] as const,
  disputes: (query: DisputeQuery) => [...bookingKeys.problems(), 'disputes', query] as const,
  reliability: (page: number) => [...bookingKeys.problems(), 'reliability', page] as const,
  settings: () => [...bookingKeys.all, 'settings'] as const,
  user: (id: string) => [...bookingKeys.all, 'user', id] as const,
};

const api = loadBookingsApi;

/** Totals and chart for a period; waits (no request) while a custom range is incomplete. */
export const useBookingSummary = (query: ActivityQuery | null) =>
  useQuery({
    queryKey: bookingKeys.summary(query ?? { period: 'custom' }),
    queryFn: async () => (await api()).getSummary(query ?? { period: 'custom' }),
    enabled: query !== null,
    placeholderData: keepPreviousData,
  });

export const useSessionList = (query: SessionListQuery) =>
  useQuery({
    queryKey: bookingKeys.sessionList(query),
    queryFn: async () => (await api()).listSessions(query),
    placeholderData: keepPreviousData,
  });

export const useSession = (id: string) =>
  useQuery({
    queryKey: bookingKeys.session(id),
    queryFn: async () => (await api()).getSession(id),
  });

/** After a change to one session: show the new detail, refresh every list and the problems. */
function useSessionChange<TInput>(run: (input: TInput) => Promise<AdminSessionDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (detail) => {
      queryClient.setQueryData(bookingKeys.session(detail.id), detail);
      void queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          if (key[0] !== 'bookings') return false;
          // Keep the detail just written; refresh lists, totals, problems and profiles.
          return !(key[1] === 'sessions' && key[2] === 'detail' && key[3] === detail.id);
        },
      });
    },
  });
}

export const useCancelSession = () =>
  useSessionChange(async ({ id, note }: { id: string; note: string }) =>
    (await api()).cancelSession(id, note),
  );

export const useReverseNoShow = () =>
  useSessionChange(async ({ id, userId, note }: { id: string; userId: string; note: string }) =>
    (await api()).reverseNoShow(id, userId, note),
  );

export const useClearLateCancellation = () =>
  useSessionChange(async ({ id, userId, note }: { id: string; userId: string; note: string }) =>
    (await api()).clearLateCancellation(id, userId, note),
  );

export const useDisputes = (query: DisputeQuery, enabled = true) =>
  useQuery({
    queryKey: bookingKeys.disputes(query),
    queryFn: async () => (await api()).listDisputes(query),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useResolveDispute = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: ResolveInput }) =>
      (await api()).resolveDispute(id, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: bookingKeys.all }),
  });
};

export const useReliability = (page: number) =>
  useQuery({
    queryKey: bookingKeys.reliability(page),
    queryFn: async () => (await api()).listReliability(page),
    placeholderData: keepPreviousData,
  });

export const useRestrict = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RestrictInput) => (await api()).restrict(input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: bookingKeys.all }),
  });
};

export const useLiftRestriction = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => (await api()).liftRestriction(userId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: bookingKeys.all }),
  });
};

export const useBookingSettings = (enabled = true) =>
  useQuery({
    queryKey: bookingKeys.settings(),
    queryFn: async () => (await api()).getSettings(),
    enabled,
  });

export const useSaveBookingSettings = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (settings: BookingSettings) => (await api()).saveSettings(settings),
    onSuccess: (result) => queryClient.setQueryData(bookingKeys.settings(), result),
  });
};

export const useUserSessions = (id: string, enabled = true) =>
  useQuery({
    queryKey: bookingKeys.user(id),
    queryFn: async () => (await api()).getUserSessions(id),
    enabled,
  });

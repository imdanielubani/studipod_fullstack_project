'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { isApiError } from '@/lib/api/api-error';
import { useRealtime, useRealtimeRestored } from '@/lib/realtime';

import {
  loadModerationApi,
  MODERATION_ERROR_CODES,
  moderationSource,
  type AccountStanding,
  type Notice,
} from '../api';

export const moderationKeys = {
  all: ['moderation'] as const,
  standing: ['moderation', 'me'] as const,
  token: (token: string) => ['moderation', 'token', token] as const,
};

/** Decisions are rare: checked once a minute and when you come back to the tab. */
export const STANDING_REFRESH_MS = 60_000;

/** With the built-in sample there are no decisions to show. */
export const HAS_MODERATION = moderationSource() !== 'sample';

const api = () => loadModerationApi();

/** Your account standing: active restriction, decisions (last 90 days), report outcomes. */
export function useAccountStanding({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: moderationKeys.standing,
    queryFn: async () => (await api()).standing(),
    refetchInterval: STANDING_REFRESH_MS,
    staleTime: 30_000,
    retry: 1,
    enabled: enabled && HAS_MODERATION,
  });
}

/**
 * A decision or an appeal outcome about you (`standing:updated`), or events missed while the
 * socket was away: load your standing again, so the banner and Account standing update.
 */
export function useStandingRealtime() {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: moderationKeys.standing });
  useRealtime('standing:updated', refresh);
  useRealtimeRestored('/notifications', refresh);
}

/** The newest decision you haven't seen yet (the banner shows it once). */
export function unseenNotice(standing: AccountStanding | undefined): Notice | null {
  return standing?.notices.find((notice) => notice.seenAt === null) ?? null;
}

/** Whether a decision banner is waiting, so the shell's own banners can wait their turn. */
export function useHasUnseenNotice(): boolean {
  const standing = useAccountStanding();
  return unseenNotice(standing.data) !== null;
}

export function useMarkNoticeSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (noticeId: string) => (await api()).markSeen(noticeId),
    onMutate: (noticeId) => {
      // Hide the banner at once; the next answer confirms it.
      queryClient.setQueryData<AccountStanding>(moderationKeys.standing, (standing) =>
        standing
          ? {
              ...standing,
              notices: standing.notices.map((notice) =>
                notice.id === noticeId
                  ? { ...notice, seenAt: notice.seenAt ?? new Date().toISOString() }
                  : notice,
              ),
            }
          : standing,
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: moderationKeys.standing }),
  });
}

export function useAppeal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ decisionId, message }: { decisionId: string; message: string }) =>
      (await api()).appeal(decisionId, message.trim()),
    onSettled: () => queryClient.invalidateQueries({ queryKey: moderationKeys.standing }),
  });
}

/** Why an appeal wasn't sent, in words the appeal screens use. */
export type AppealProblem = 'closed' | 'already' | 'invalidLink' | 'other';

export function appealProblemOf(error: unknown): AppealProblem {
  if (!isApiError(error)) return 'other';
  switch (error.code) {
    case MODERATION_ERROR_CODES.appealClosed:
      return 'closed';
    case MODERATION_ERROR_CODES.alreadyAppealed:
      return 'already';
    case MODERATION_ERROR_CODES.invalidToken:
      return 'invalidLink';
    default:
      return 'other';
  }
}

/** The support address a public appeal error carries, for people who can't log in. */
export function supportEmailOf(error: unknown): string | null {
  if (!isApiError(error)) return null;
  const value = error.meta.supportEmail;
  return typeof value === 'string' && value.includes('@') ? value : null;
}

/** The decision an appeal link points to (public: no sign-in). */
export function useTokenDecision(token: string | null) {
  return useQuery({
    queryKey: moderationKeys.token(token ?? ''),
    queryFn: async () => (await api()).tokenDecision(token ?? ''),
    enabled: token !== null,
    retry: false,
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });
}

export function useTokenAppeal() {
  return useMutation({
    mutationFn: async ({ token, message }: { token: string; message: string }) =>
      (await api()).appealWithToken(token, message.trim()),
  });
}

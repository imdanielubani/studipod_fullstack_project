'use client';

import {
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryKey,
} from '@tanstack/react-query';
import { useEffect } from 'react';

import { screenId } from '@/features/feed/api/adapt';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { onFeedBlockSynced } from '@/features/feed/lib/feed-sync';
import { useRealtime, useRealtimeRestored } from '@/lib/realtime';

import {
  loadPartnersApi,
  type BlockSource,
  type BlockedUser,
  type DiscoverPage,
  type DiscoverQuery,
  type NewReport,
  type NewRequest,
  type Partner,
  type PartnerRequests,
  type PartnersOverview,
  type Relation,
} from '../api';

export const partnersKeys = {
  all: ['partners'] as const,
  overview: ['partners', 'overview'] as const,
  discover: (query: Omit<DiscoverQuery, 'offset'>) => ['partners', 'discover', query] as const,
  count: (query: DiscoverQuery | null) => ['partners', 'discover-count', query] as const,
  profile: (id: string) => ['partners', 'profile', id] as const,
  times: (id: string) => ['partners', 'times', id] as const,
  requests: ['partners', 'requests'] as const,
  list: ['partners', 'list'] as const,
  blocks: ['partners', 'blocks'] as const,
};

const STALE_MS = 30_000;
const api = () => loadPartnersApi();
/** The Feed's queries (feedKeys.all): their posts come back or go once a block changes. */
const FEED_KEY = ['feed'] as const;

/**
 * A block or unblock made here shows in the Feed at once: their posts, comments and
 * profile follow the new choice without a reload.
 */
function useTellFeedAboutBlock() {
  const queryClient = useQueryClient();
  return (userId: string, isBlocked: boolean) => {
    useFeedStore.getState().learn({ blocked: { [screenId(userId)]: isBlocked } });
    void queryClient.invalidateQueries({ queryKey: FEED_KEY });
  };
}

/** Exams, filter options, the rules from the admin dashboard and this week's allowance. */
export function partnersOverviewOptions() {
  return queryOptions({
    queryKey: partnersKeys.overview,
    queryFn: async () => (await api()).overview(),
    staleTime: STALE_MS,
    retry: 1,
  });
}

export function usePartnersOverview() {
  return useQuery(partnersOverviewOptions());
}

/** Discover, a page at a time ("Show more"); the previous list stays while the next loads. */
export function useDiscover(query: DiscoverQuery | null) {
  const { offset: _offset, ...key } = query ?? ({} as DiscoverQuery);
  return useInfiniteQuery({
    queryKey: partnersKeys.discover(key as Omit<DiscoverQuery, 'offset'>),
    queryFn: async ({ pageParam }) =>
      (await api()).discover({ ...(query as DiscoverQuery), offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((sum, page) => sum + page.items.length, 0);
      return loaded < last.total && last.items.length > 0 ? loaded : undefined;
    },
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
    retry: 1,
    enabled: query !== null,
  });
}

/**
 * How many candidates a set of filters would show ("Show 24 candidates"), with that exam's
 * language and country choices.
 */
export function useDiscoverCount(query: DiscoverQuery | null) {
  return useQuery({
    queryKey: [...partnersKeys.count(query), 'page'] as const,
    queryFn: async (): Promise<Pick<DiscoverPage, 'total' | 'facets'>> => {
      const page = await (await api()).discover({ ...(query as DiscoverQuery), limit: 1 });
      return { total: page.total, facets: page.facets };
    },
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
    retry: 1,
    enabled: query !== null,
  });
}

/** A candidate's full profile, fetched when the popup opens (or its trigger is touched). */
export function candidateProfileOptions(id: string | null) {
  return queryOptions({
    queryKey: partnersKeys.profile(id ?? ''),
    queryFn: async () => (await api()).profile(id ?? ''),
    staleTime: STALE_MS,
    retry: 1,
    enabled: id !== null,
  });
}

export function useCandidateProfile(id: string | null) {
  return useQuery(candidateProfileOptions(id));
}

/** Your own study times to suggest to someone, fetched when the Connect popup opens. */
export function suggestableTimesOptions(id: string | null) {
  return queryOptions({
    queryKey: partnersKeys.times(id ?? ''),
    queryFn: async () => (await api()).suggestableTimes(id ?? ''),
    staleTime: STALE_MS,
    retry: 1,
    enabled: id !== null,
  });
}

export function useSuggestableTimes(id: string | null) {
  return useQuery(suggestableTimesOptions(id));
}

export function partnerRequestsOptions() {
  return queryOptions({
    queryKey: partnersKeys.requests,
    queryFn: async () => (await api()).listRequests(),
    staleTime: STALE_MS,
    retry: 1,
  });
}

export function usePartnerRequests() {
  return useQuery(partnerRequestsOptions());
}

export function partnersListOptions() {
  return queryOptions({
    queryKey: partnersKeys.list,
    queryFn: async () => (await api()).listPartners(),
    staleTime: STALE_MS,
    retry: 1,
  });
}

export function usePartnersList() {
  return useQuery(partnersListOptions());
}

export function useBlockedUsers() {
  const queryClient = useQueryClient();
  // Blocks and unblocks made in the Feed while this list is open.
  useEffect(
    () =>
      onFeedBlockSynced(
        () => void queryClient.invalidateQueries({ queryKey: partnersKeys.blocks }),
      ),
    [queryClient],
  );
  return useQuery({
    queryKey: partnersKeys.blocks,
    queryFn: async () => (await api()).listBlocks(),
    staleTime: STALE_MS,
    // Opened after a block in the Feed: always the list as it is now.
    refetchOnMount: 'always',
    retry: 1,
  });
}

/**
 * Requests and acceptances arrive as notifications: when one does (or the connection comes
 * back), Find partners and Home's suggestions load again, so someone who just became a
 * partner leaves Discover at once instead of after the cache goes stale.
 */
export function usePartnersRealtime() {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: partnersKeys.all });
  useRealtime('notification:created', refresh);
  useRealtimeRestored('/notifications', refresh);
}

type DiscoverData = InfiniteData<DiscoverPage, number>;

/**
 * Optimistic edits to cached lists: applied at once, undone if the call fails, and the
 * whole of Find partners refreshed from the server once it settles.
 */
function useOptimistic() {
  const queryClient = useQueryClient();
  const edit = async <T>(key: QueryKey, change: (value: T) => T) => {
    await queryClient.cancelQueries({ queryKey: key });
    const previous = queryClient.getQueryData<T>(key);
    if (previous !== undefined) queryClient.setQueryData<T>(key, change(previous));
    return { key, previous };
  };

  const setRelation = (id: string, relation: Relation) =>
    queryClient.setQueriesData<DiscoverData>({ queryKey: ['partners', 'discover'] }, (data) =>
      data
        ? {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.map((item) => (item.id === id ? { ...item, relation } : item)),
            })),
          }
        : data,
    );

  const rollback = (saved: { key: QueryKey; previous: unknown }[] | undefined) => {
    for (const entry of saved ?? []) queryClient.setQueryData(entry.key, entry.previous);
  };

  const refresh = () => queryClient.invalidateQueries({ queryKey: partnersKeys.all });

  return { queryClient, edit, setRelation, rollback, refresh };
}

export function useSendRequest() {
  const { queryClient, setRelation, refresh } = useOptimistic();
  return useMutation({
    mutationFn: async (input: NewRequest) => (await api()).sendRequest(input),
    onSuccess: (sent, input) => {
      setRelation(input.recipientId, 'requested');
      queryClient.setQueryData<PartnersOverview>(partnersKeys.overview, (overview) =>
        overview
          ? {
              ...overview,
              allowance: { ...overview.allowance, used: overview.allowance.used + 1 },
            }
          : overview,
      );
      queryClient.setQueryData<PartnerRequests>(partnersKeys.requests, (requests) =>
        requests ? { ...requests, sent: [sent, ...requests.sent] } : requests,
      );
    },
    onSettled: refresh,
  });
}

const withoutRequest =
  (id: string) =>
  (requests: PartnerRequests): PartnerRequests => ({
    received: requests.received.filter((entry) => entry.id !== id),
    sent: requests.sent.filter((entry) => entry.id !== id),
  });

/** Accept: the request leaves the list and the new partner joins My partners. */
export function useAcceptRequest() {
  const { queryClient, edit, rollback, refresh } = useOptimistic();
  return useMutation({
    mutationFn: async (id: string) => (await api()).acceptRequest(id),
    onMutate: async (id) => [await edit(partnersKeys.requests, withoutRequest(id))],
    onSuccess: (partner) =>
      queryClient.setQueryData<Partner[]>(partnersKeys.list, (list) =>
        list ? [partner, ...list.filter((entry) => entry.id !== partner.id)] : list,
      ),
    onError: (_error, _id, saved) => rollback(saved),
    onSettled: refresh,
  });
}

export function useDeclineRequest() {
  const { edit, rollback, refresh } = useOptimistic();
  return useMutation({
    mutationFn: async (id: string) => (await api()).declineRequest(id),
    onMutate: async (id) => [await edit(partnersKeys.requests, withoutRequest(id))],
    onError: (_error, _id, saved) => rollback(saved),
    onSettled: refresh,
  });
}

/** Withdraw a sent request; `candidateId` puts Connect back on their card. */
export function useWithdrawRequest() {
  const { edit, rollback, refresh, setRelation } = useOptimistic();
  return useMutation({
    mutationFn: async ({ id }: { id: string; candidateId: string }) =>
      (await api()).withdrawRequest(id),
    onMutate: async ({ id }) => [await edit(partnersKeys.requests, withoutRequest(id))],
    onSuccess: (_result, { candidateId }) => setRelation(candidateId, 'none'),
    onError: (_error, _input, saved) => rollback(saved),
    onSettled: refresh,
  });
}

const withoutPartner = (userId: string) => (list: Partner[]) =>
  list.filter((entry) => entry.id !== userId);

/** Blocking withdraws every request between the two of you, either way. */
const withoutRequestsWith =
  (userId: string) =>
  (requests: PartnerRequests): PartnerRequests => ({
    received: requests.received.filter((entry) => entry.candidate.id !== userId),
    sent: requests.sent.filter((entry) => entry.candidate.id !== userId),
  });

export function useRemovePartner() {
  const { edit, rollback, refresh } = useOptimistic();
  return useMutation({
    mutationFn: async (userId: string) => (await api()).removePartner(userId),
    onMutate: async (userId) => [await edit(partnersKeys.list, withoutPartner(userId))],
    onError: (_error, _id, saved) => rollback(saved),
    onSettled: refresh,
  });
}

/** Block: they leave My partners, Requests and Discover at once. */
export function useBlockUser() {
  const { edit, rollback, refresh } = useOptimistic();
  const tellFeed = useTellFeedAboutBlock();
  return useMutation({
    mutationFn: async ({ userId, source }: { userId: string; source: BlockSource }) =>
      (await api()).block(userId, source),
    onMutate: async ({ userId }) => [
      await edit(partnersKeys.list, withoutPartner(userId)),
      await edit(partnersKeys.requests, withoutRequestsWith(userId)),
    ],
    onSuccess: (_result, { userId }) => tellFeed(userId, true),
    onError: (_error, _input, saved) => rollback(saved),
    onSettled: refresh,
  });
}

export function useUnblockUser() {
  const { edit, rollback, refresh } = useOptimistic();
  const tellFeed = useTellFeedAboutBlock();
  return useMutation({
    mutationFn: async (userId: string) => (await api()).unblock(userId),
    onMutate: async (userId) => [
      await edit<BlockedUser[]>(partnersKeys.blocks, (list) =>
        list.filter((entry) => entry.userId !== userId),
      ),
    ],
    onSuccess: (_result, userId) => tellFeed(userId, false),
    onError: (_error, _id, saved) => rollback(saved),
    onSettled: refresh,
  });
}

export function useReportUser() {
  const { edit, rollback, refresh } = useOptimistic();
  const tellFeed = useTellFeedAboutBlock();
  return useMutation({
    mutationFn: async (input: NewReport) => (await api()).report(input),
    onSuccess: (_result, input) => {
      if (input.alsoBlock) tellFeed(input.userId, true);
    },
    onMutate: async (input) =>
      input.alsoBlock
        ? [
            await edit(partnersKeys.list, withoutPartner(input.userId)),
            await edit(partnersKeys.requests, withoutRequestsWith(input.userId)),
          ]
        : [],
    onError: (_error, _input, saved) => rollback(saved),
    onSettled: refresh,
  });
}

/** Counts for several sets of filters at once (the "widen your search" suggestions). */
export function useDiscoverCounts(entries: readonly { id: string; query: DiscoverQuery | null }[]) {
  return useQueries({
    queries: entries.map(({ id, query }) => ({
      queryKey: [...partnersKeys.count(query), id] as const,
      queryFn: async () =>
        (await (await api()).discover({ ...(query as DiscoverQuery), limit: 1 })).total,
      staleTime: STALE_MS,
      retry: 1,
      enabled: query !== null,
    })),
  });
}

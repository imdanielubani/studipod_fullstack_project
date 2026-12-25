'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { isApiError } from '@/services/http/api-error';
import { useAdminRealtimeEvent } from '@/services/realtime/use-admin-realtime';

import type {
  AccessQuery,
  ActivityQuery,
  CollectionQuery,
  CommentQuery,
  ContentKind,
  ContentQuery,
  FeedChange,
  FeedChangeResponse,
  FeedChangeResult,
  FeedSummary,
  PhotoQuery,
  StoryQuery,
} from './contract';
import { loadFeedApi } from './index';

/** Query keys for the Feed screens. Every change reloads all of them. */
export const feedKeys = {
  all: ['feed-moderation'] as const,
  summary: () => [...feedKeys.all, 'summary'] as const,
  filters: () => [...feedKeys.all, 'filters'] as const,
  content: (query: ContentQuery) => [...feedKeys.all, 'content', query] as const,
  contentItem: (id: string, kind: ContentKind) => [...feedKeys.all, 'content', kind, id] as const,
  comments: (query: CommentQuery) => [...feedKeys.all, 'comments', query] as const,
  comment: (id: string) => [...feedKeys.all, 'comment', id] as const,
  photos: (query: PhotoQuery) => [...feedKeys.all, 'photos', query] as const,
  photo: (id: string) => [...feedKeys.all, 'photo', id] as const,
  collections: (query: CollectionQuery) => [...feedKeys.all, 'collections', query] as const,
  collection: (id: string) => [...feedKeys.all, 'collection', id] as const,
  stories: (query: StoryQuery) => [...feedKeys.all, 'stories', query] as const,
  story: (id: string) => [...feedKeys.all, 'story', id] as const,
  access: (query: AccessQuery) => [...feedKeys.all, 'access', query] as const,
  activity: (query: ActivityQuery) => [...feedKeys.all, 'activity', query] as const,
};

const api = loadFeedApi;

/** Gone, changed by someone else, or not allowed: the screens are out of date. */
const isStale = (error: unknown) =>
  isApiError(error) && (error.status === 403 || error.status === 404 || error.status === 409);

/**
 * Keeps the rows on screen while the next page loads, but not when the tab, search or
 * filters change: those show the loading rows, so no row is shown under the wrong columns.
 */
function keepWhilePaging<Q extends { page: number }>(query: Q) {
  const withoutPage = (value: Q) => JSON.stringify({ ...value, page: 0 });
  return <T>(previous: T | undefined, previousQuery?: { queryKey: readonly unknown[] }) => {
    const before = previousQuery?.queryKey[2] as Q | undefined;
    return before && withoutPage(before) === withoutPage(query) ? previous : undefined;
  };
}
/** The sidebar count refreshes every minute when the socket isn't available. */
const SUMMARY_REFRESH_MS = 60_000;

/**
 * Reported feed items waiting, for the Feed sidebar badge. The /admin socket's feed:summary
 * event updates it at once (a new report, or a decision elsewhere) and refreshes the Feed
 * screens, whose report counts change too.
 */
export function useFeedWaitingCount(enabled: boolean): number {
  const queryClient = useQueryClient();
  const summary = useQuery({
    queryKey: feedKeys.summary(),
    queryFn: async () => (await api()).getSummary(),
    enabled,
    refetchInterval: SUMMARY_REFRESH_MS,
  });
  useAdminRealtimeEvent(
    'feed:summary',
    ({ waiting }) => {
      queryClient.setQueryData<FeedSummary>(feedKeys.summary(), (current) =>
        current ? { ...current, waiting } : { waiting },
      );
      void queryClient.invalidateQueries({
        queryKey: feedKeys.all,
        predicate: (query) => query.queryKey[1] !== 'summary',
      });
    },
    enabled,
  );
  return enabled && summary.data ? summary.data.waiting : 0;
}

/** Exams, paused candidates' exams and administrators for the Filters popups. */
export const useFeedFilters = (enabled = true) =>
  useQuery({
    queryKey: feedKeys.filters(),
    queryFn: async () => (await api()).getFilters(),
    enabled,
  });

export const useContentList = (query: ContentQuery) =>
  useQuery({
    queryKey: feedKeys.content(query),
    queryFn: async () => (await api()).listContent(query),
    placeholderData: keepWhilePaging(query),
  });

export const useCommentList = (query: CommentQuery) =>
  useQuery({
    queryKey: feedKeys.comments(query),
    queryFn: async () => (await api()).listComments(query),
    placeholderData: keepWhilePaging(query),
  });

export const usePhotoList = (query: PhotoQuery) =>
  useQuery({
    queryKey: feedKeys.photos(query),
    queryFn: async () => (await api()).listPhotos(query),
    placeholderData: keepWhilePaging(query),
  });

export const useCollectionList = (query: CollectionQuery) =>
  useQuery({
    queryKey: feedKeys.collections(query),
    queryFn: async () => (await api()).listCollections(query),
    placeholderData: keepWhilePaging(query),
  });

export const useStoryList = (query: StoryQuery) =>
  useQuery({
    queryKey: feedKeys.stories(query),
    queryFn: async () => (await api()).listStories(query),
    placeholderData: keepWhilePaging(query),
  });

export const useAccessList = (query: AccessQuery) =>
  useQuery({
    queryKey: feedKeys.access(query),
    queryFn: async () => (await api()).listAccess(query),
    placeholderData: keepWhilePaging(query),
  });

export const useActivityList = (query: ActivityQuery) =>
  useQuery({
    queryKey: feedKeys.activity(query),
    queryFn: async () => (await api()).listActivity(query),
    placeholderData: keepWhilePaging(query),
  });

export const useContentItem = (id: string, kind: ContentKind, enabled = true) =>
  useQuery({
    queryKey: feedKeys.contentItem(id, kind),
    queryFn: async () => (await api()).getContent(id, kind),
    enabled,
  });

export const useCommentItem = (id: string, enabled = true) =>
  useQuery({
    queryKey: feedKeys.comment(id),
    queryFn: async () => (await api()).getComment(id),
    enabled,
  });

export const usePhotoItem = (id: string, enabled = true) =>
  useQuery({
    queryKey: feedKeys.photo(id),
    queryFn: async () => (await api()).getPhoto(id),
    enabled,
  });

export const useCollectionItem = (id: string, enabled = true) =>
  useQuery({
    queryKey: feedKeys.collection(id),
    queryFn: async () => (await api()).getCollection(id),
    enabled,
  });

export const useStoryItem = (id: string, enabled = true) =>
  useQuery({
    queryKey: feedKeys.story(id),
    queryFn: async () => (await api()).getStory(id),
    enabled,
  });

/** Every list, count and item may show the change: reload them all. */
function useRefreshFeed() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: feedKeys.all });
}

/** A change: saved at once, or a challenge for the emailed code. */
export function useFeedChange() {
  const refresh = useRefreshFeed();
  return useMutation({
    mutationFn: async (change: FeedChange): Promise<FeedChangeResponse> =>
      (await api()).change(change),
    onSuccess: (response) => {
      if (!('challenge' in response)) void refresh();
    },
    onError: (error) => {
      if (isStale(error)) void refresh();
    },
  });
}

export function useConfirmFeedChange() {
  const refresh = useRefreshFeed();
  return useMutation({
    mutationFn: async ({
      challengeId,
      code,
    }: {
      challengeId: string;
      code: string;
    }): Promise<FeedChangeResult> => (await api()).confirm(challengeId, code),
    onSuccess: () => void refresh(),
    onError: (error) => {
      if (isStale(error)) void refresh();
    },
  });
}

export function useResendFeedCode() {
  return useMutation({
    mutationFn: async (challengeId: string) => (await api()).resend(challengeId),
  });
}

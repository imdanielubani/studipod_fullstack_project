'use client';

import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';

import { getFeedApi, isFeedLive, type ApiComment, type ApiPage, type ApiPost } from '../api';
import {
  apiId,
  peopleIn,
  peopleInComments,
  screenId,
  toComment,
  toPerson,
  toPost,
  toReel,
} from '../api/adapt';
import { setPersonCounts, useFeedCache } from '../lib/feed-cache';
import { useFeedStore } from '../lib/feed-store';
import { ME_ID } from '../lib/sample-feed';
import type { FeedComment, FeedPerson, FeedPost, FeedReel } from '../lib/types';

/**
 * The Feed's reads from studipod-backend. Each one keeps what it loaded in feed-cache (so
 * feedPerson and findPost know it) and tells feed-store what the server says about saves,
 * watched reels and the rest. All are off while the Feed runs on the sample.
 */

export const feedKeys = {
  all: ['feed'] as const,
  home: ['feed', 'home'] as const,
  status: ['feed', 'status'] as const,
  post: (id: string) => ['feed', 'post', id] as const,
  reels: (tab: 'forYou' | 'partners') => ['feed', 'reels', tab] as const,
  partnerReels: ['feed', 'partner-reels'] as const,
  saved: ['feed', 'saved'] as const,
  profile: (id: string) => ['feed', 'profile', id] as const,
  personPosts: (id: string) => ['feed', 'person-posts', id] as const,
  connections: (id: string, kind: string) => ['feed', 'connections', id, kind] as const,
  comments: (id: string) => ['feed', 'comments', id] as const,
  likers: (id: string) => ['feed', 'likers', id] as const,
  mutes: ['feed', 'mutes'] as const,
};

/** Loaded posts: remembered, with what they say about saves, watching and requests. */
export function rememberPosts(views: readonly ApiPost[]): { posts: FeedPost[]; reels: FeedReel[] } {
  const posts = views.map(toPost);
  const reels = views.filter((view) => view.kind === 'reel').map(toReel);
  const people = peopleIn(views);
  useFeedCache.getState().remember({ people, posts, reels });
  useFeedStore.getState().learn({
    saved: Object.fromEntries(views.map((view) => [view.id, view.isSaved])),
    seenReels: Object.fromEntries(
      views.filter((view) => view.kind === 'reel').map((view) => [view.id, view.isSeen]),
    ),
    requested: Object.fromEntries(
      views
        .filter((view) => view.author.relationship !== 'you')
        .map((view) => [screenId(view.author.id), view.author.relationship === 'requested']),
    ),
  });
  return { posts, reels };
}

function rememberComments(parentId: string, comments: readonly ApiComment[]): FeedComment[] {
  useFeedCache.getState().remember({ people: peopleInComments(comments) });
  const list = comments.map(toComment);
  useFeedCache.getState().setComments(parentId, list);
  return list;
}

const LIVE = isFeedLive();
const STALE_MS = 30_000;

function pageQuery(
  key: readonly unknown[],
  load: (cursor: string | undefined) => Promise<ApiPage>,
  enabled = true,
) {
  return {
    queryKey: key,
    queryFn: async ({ pageParam }: { pageParam: string | null }) => {
      const page = await load(pageParam ?? undefined);
      return { ...rememberPosts(page.items), nextCursor: page.nextCursor };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last: { nextCursor: string | null }) => last.nextCursor,
    enabled: LIVE && enabled,
    staleTime: STALE_MS,
  };
}

/** Feed home: posts and reels from the last 24 hours, newest first, 10 at a time. */
export function homeFeedOptions() {
  return infiniteQueryOptions(pageQuery(feedKeys.home, (cursor) => getFeedApi().home(cursor)));
}

export function useHomeFeedQuery() {
  return useInfiniteQuery(homeFeedOptions());
}

export function useReelsQuery(tab: 'forYou' | 'partners') {
  return useInfiniteQuery(
    pageQuery(feedKeys.reels(tab), (cursor) => getFeedApi().reels(tab, cursor)),
  );
}

export function useSavedQuery(enabled = true) {
  return useInfiniteQuery(
    pageQuery(feedKeys.saved, (cursor) => getFeedApi().saved(cursor), enabled),
  );
}

/** Everything on a profile's grid (no 24-hour limit). `me` is the signed-in candidate. */
export function personPostsOptions(personId: string, enabled = true) {
  return infiniteQueryOptions(
    pageQuery(
      feedKeys.personPosts(personId),
      async (cursor) => {
        const page = await getFeedApi().personPosts(apiId(personId), cursor);
        if (personId === ME_ID && !cursor) {
          useFeedStore.getState().setMyPosts(page.items.map(toPost));
        }
        return page;
      },
      enabled,
    ),
  );
}

export function usePersonPostsQuery(personId: string, enabled = true) {
  return useInfiniteQuery(personPostsOptions(personId, enabled));
}

export type PartnerReelsData = {
  mine: readonly FeedReel[];
  groups: readonly { person: FeedPerson; reels: readonly FeedReel[]; hasUnseen: boolean }[];
};

export function usePartnerReelsQuery() {
  return useQuery({
    queryKey: feedKeys.partnerReels,
    queryFn: async (): Promise<PartnerReelsData> => {
      const data = await getFeedApi().partnerReels();
      rememberPosts([...data.mine, ...data.groups.flatMap((group) => group.reels)]);
      const people = data.groups.map((group) => toPerson(group.person));
      useFeedCache.getState().remember({ people });
      return {
        mine: data.mine.map(toReel),
        groups: data.groups.map((group, index) => ({
          person: people[index]!,
          reels: group.reels.map(toReel),
          hasUnseen: group.hasUnseen,
        })),
      };
    },
    enabled: LIVE,
    staleTime: STALE_MS,
  });
}

/** Whether the candidate can post now, and their exams for "Exam candidates". */
export function postingStatusOptions() {
  return queryOptions({
    queryKey: feedKeys.status,
    queryFn: () => getFeedApi().status(),
    enabled: LIVE,
    staleTime: STALE_MS,
  });
}

export function usePostingStatusQuery() {
  return useQuery(postingStatusOptions());
}

/** One post or reel (links, the post page, shared posts in chats). */
export function feedPostOptions(id: string, enabled = true) {
  return queryOptions({
    queryKey: feedKeys.post(id),
    queryFn: async () => {
      const view = await getFeedApi().post(id);
      return rememberPosts([view]).posts[0]!;
    },
    enabled: LIVE && enabled && id.length > 0,
    staleTime: STALE_MS,
    retry: false,
  });
}

export function useFeedPostQuery(id: string, enabled = true) {
  return useQuery(feedPostOptions(id, enabled));
}

/** A profile's header: their details with counts, muted and unfollowed. */
export function profileOptions(personId: string, enabled = true) {
  return queryOptions({
    queryKey: feedKeys.profile(personId),
    queryFn: async () => {
      const data = await getFeedApi().profile(apiId(personId));
      const person = toPerson(data.person);
      useFeedCache.getState().remember({
        people: [person, ...data.followedBy.map(toPerson)],
      });
      setPersonCounts(person.id, {
        postCount: data.postCount,
        followerCount: data.followerCount,
        followingCount: data.followingCount,
      });
      useFeedStore.getState().learn({
        muted: { [person.id]: data.isMuted },
        unfollowed: { [person.id]: data.isUnfollowed },
        ...(person.id === ME_ID
          ? {}
          : { requested: { [person.id]: data.person.relationship === 'requested' } }),
      });
      return {
        person: useFeedCache.getState().people[person.id] ?? person,
        hasUnseenReel: data.hasUnseenReel,
        followedBy: data.followedBy.map(toPerson),
        followedByCount: data.followedByCount,
        joinedAt: data.joinedAt,
      };
    },
    enabled: LIVE && enabled,
    staleTime: STALE_MS,
    retry: false,
  });
}

export function useProfileQuery(personId: string, enabled = true) {
  return useQuery(profileOptions(personId, enabled));
}

export function useConnectionsQuery(
  personId: string,
  kind: 'followers' | 'following',
  page = 1,
  enabled = true,
) {
  return useQuery({
    queryKey: [...feedKeys.connections(personId, kind), page],
    queryFn: async () => {
      const data = await getFeedApi().connections(apiId(personId), kind, page);
      const people = data.items.map(toPerson);
      useFeedCache.getState().remember({ people });
      return { people, total: data.total, pageSize: data.pageSize };
    },
    enabled: LIVE && enabled,
    staleTime: STALE_MS,
  });
}

/** Every comment on a post or reel, oldest first, with replies (all pages). */
export function commentsOptions(parentId: string, enabled = true) {
  return queryOptions({
    queryKey: feedKeys.comments(parentId),
    queryFn: async () => {
      const api = getFeedApi();
      const all: ApiComment[] = [];
      let cursor: string | undefined;
      let total = 0;
      do {
        const page = await api.comments(parentId, cursor);
        all.push(...page.items);
        total = page.total;
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      return { comments: rememberComments(parentId, all), total };
    },
    enabled: LIVE && enabled && parentId.length > 0,
    staleTime: 10_000,
  });
}

export function useCommentsQuery(parentId: string, enabled = true) {
  return useQuery(commentsOptions(parentId, enabled));
}

export function likersOptions(postId: string, enabled = true) {
  return infiniteQueryOptions({
    queryKey: feedKeys.likers(postId),
    queryFn: async ({ pageParam }) => {
      const page = await getFeedApi().likers(postId, pageParam ?? undefined);
      const people = page.items.map(toPerson);
      useFeedCache.getState().remember({ people });
      return { people, nextCursor: page.nextCursor, total: page.total };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: LIVE && enabled,
    staleTime: STALE_MS,
  });
}

export function useLikersQuery(postId: string, enabled = true) {
  return useInfiniteQuery(likersOptions(postId, enabled));
}

/** Settings › Muted and blocked: people muted in the Feed. */
export function useMutesQuery(enabled = true) {
  return useQuery({
    queryKey: feedKeys.mutes,
    queryFn: async () => {
      const data = await getFeedApi().mutes();
      const people = data.items.map(toPerson);
      useFeedCache.getState().remember({ people });
      useFeedStore
        .getState()
        .learn({ muted: Object.fromEntries(people.map((person) => [person.id, true])) });
      return people;
    },
    enabled: LIVE && enabled,
    staleTime: STALE_MS,
  });
}

/** Reloads the Feed's lists after a change (a new post, a deleted one). */
export function refreshFeed(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: feedKeys.all });
}

export function useRefreshFeed(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => refreshFeed(queryClient), [queryClient]);
}

/** Followers or Following, 20 at a time ("Show more" loads the next page). */
export function connectionsPagesOptions(
  personId: string,
  kind: 'followers' | 'following',
  enabled = true,
) {
  return infiniteQueryOptions({
    queryKey: [...feedKeys.connections(personId, kind), 'pages'] as const,
    queryFn: async ({ pageParam }) => {
      const data = await getFeedApi().connections(apiId(personId), kind, pageParam);
      const people = data.items.map(toPerson);
      useFeedCache.getState().remember({ people });
      return { people, total: data.total, page: data.page, pageSize: data.pageSize };
    },
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    enabled: LIVE && enabled,
    staleTime: STALE_MS,
  });
}

export function useConnectionsPagesQuery(
  personId: string,
  kind: 'followers' | 'following',
  enabled = true,
) {
  return useInfiniteQuery(connectionsPagesOptions(personId, kind, enabled));
}

/** Settings › Muted and blocked, with when each person was muted. */
export function useMutedPeopleQuery(enabled = true) {
  return useQuery({
    queryKey: [...feedKeys.mutes, 'with-dates'] as const,
    queryFn: async () => {
      const data = await getFeedApi().mutes();
      const entries = data.items.map((item) => ({ person: toPerson(item), mutedAt: item.mutedAt }));
      useFeedCache.getState().remember({ people: entries.map((entry) => entry.person) });
      useFeedStore
        .getState()
        .learn({ muted: Object.fromEntries(entries.map((entry) => [entry.person.id, true])) });
      return entries;
    },
    enabled: LIVE && enabled,
    staleTime: STALE_MS,
  });
}

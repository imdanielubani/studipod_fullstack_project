'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { isFeedLive } from '../api';
import { apiId } from '../api/adapt';
import {
  getCollectionsApi,
  type ApiCollection,
  type CollectionChanges,
  type NewCollectionInput,
} from '../api/collections';
import { findOwnSamplePost } from '../api/sample-collections-api';
import { ME_ID } from '../lib/sample-feed';
import type { ApiPost } from '../api/contract';
import type { FeedCollection, FeedPost } from '../lib/types';
import { rememberPosts } from './use-feed-queries';

/**
 * Profile collections: the row on a profile, one collection's page, and New, Edit and Delete
 * on your own. From studipod-backend, or on the sample from the in-memory store over your
 * own sample posts (other people's sample collections are built in profile-data instead).
 */

export const collectionKeys = {
  all: ['feed', 'collections'] as const,
  list: (personId: string) => ['feed', 'collections', 'list', personId] as const,
  one: (id: string) => ['feed', 'collections', 'one', id] as const,
};

const STALE_MS = 30_000;

/**
 * A collection as the profile row shows it: the cover is a photo or a video's still, and one
 * that opens on a video gets the video mark.
 */
export function toCollection(view: ApiCollection): FeedCollection {
  const cover = view.cover
    ? view.cover.kind === 'photo'
      ? view.cover.url
      : (view.cover.posterUrl ?? null)
    : null;
  return {
    id: view.id,
    kind: view.cover?.kind === 'video' ? 'reels' : 'subject',
    title: view.title,
    cover: cover ?? '',
    postIds: view.postIds,
  };
}

/** A person's collections (`me` for your own, empty ones included). */
export function useCollectionsQuery(personId: string, enabled = true) {
  return useQuery({
    queryKey: collectionKeys.list(personId),
    queryFn: async () => {
      const api = getCollectionsApi();
      const data =
        personId === ME_ID ? await api.mine() : await api.personCollections(apiId(personId));
      return data.items;
    },
    // On the sample the store only holds your own.
    enabled: (isFeedLive() || personId === ME_ID) && enabled,
    staleTime: STALE_MS,
  });
}

/** The page's posts: the API's are remembered like any others; the sample's are already known. */
function postsOf(items: readonly ApiPost[]): { posts: FeedPost[] } {
  if (isFeedLive()) return rememberPosts(items);
  return {
    posts: items
      .map((item) => findOwnSamplePost(item.id))
      .filter((post): post is FeedPost => post !== undefined),
  };
}

/** One collection and its posts, 30 at a time in the owner's order. */
export function useCollectionQuery(id: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: collectionKeys.one(id),
    queryFn: async ({ pageParam }: { pageParam: string | null }) => {
      const page = await getCollectionsApi().collection(id, pageParam ?? undefined);
      return {
        collection: page.collection,
        ...postsOf(page.items),
        nextCursor: page.nextCursor,
      };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last: { nextCursor: string | null }) => last.nextCursor,
    enabled,
    staleTime: STALE_MS,
  });
}

/** New, Edit and Delete on your own collections; each reloads your row and that page. */
export function useCollectionMutations() {
  const queryClient = useQueryClient();
  const refresh = (id?: string) => {
    void queryClient.invalidateQueries({ queryKey: collectionKeys.list(ME_ID) });
    if (id) void queryClient.invalidateQueries({ queryKey: collectionKeys.one(id) });
  };
  const create = useMutation({
    mutationFn: (input: NewCollectionInput) => getCollectionsApi().create(input),
    onSuccess: (collection) => refresh(collection.id),
  });
  const update = useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: CollectionChanges }) =>
      getCollectionsApi().update(id, changes),
    onSuccess: (collection) => refresh(collection.id),
  });
  const remove = useMutation({
    mutationFn: (id: string) => getCollectionsApi().remove(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: collectionKeys.one(id) });
      refresh();
    },
  });
  return { create, update, remove };
}

'use client';

import { create } from 'zustand';

import { notify } from '@/components/ui/toast';
import { isApiError } from '@/lib/api/api-error';

import { getFeedApi, isFeedLive } from '../../api';
import { peopleInComments, toComment } from '../../api/adapt';
import { useCommentsQuery } from '../../hooks/use-feed-queries';
import { useFeedCache } from '../../lib/feed-cache';
import { useFeedStore } from '../../lib/feed-store';
import { findPost } from '../../lib/sample-feed';
import type { FeedComment } from '../../lib/types';
import { findReel } from './post-lookup';

/**
 * Comments with the API. A new comment shows at once (kept with the ones you added) and
 * goes to the server; once it is saved it keeps its place with its real id, the post's
 * count goes up by one and it is marked saved (so it is never counted twice). If the server
 * refuses, it disappears and a toast says why.
 */

/** Comments you posted this visit that the server saved (already in the post's count). */
export const useSavedComments = create<{ ids: Readonly<Record<string, true>> }>(() => ({
  ids: {},
}));

/** Added comments still on their way (not saved yet, not deleted): they add to the count. */
export function pendingCount(
  added: Readonly<Record<string, readonly FeedComment[]>>,
  parentId: string,
  saved: Readonly<Record<string, true>>,
  deleted: Readonly<Record<string, true>>,
): number {
  return Object.entries(added)
    .filter(([key]) => key === parentId || key.startsWith(`${parentId}#replies#`))
    .flatMap(([, list]) => list)
    .filter((entry) => !saved[entry.id] && !deleted[entry.id]).length;
}

/** The count for a post with the API: its own (kept up to date) plus comments on their way. */
export function useLivePendingCount(parentId: string): number {
  const added = useFeedStore((state) => state.addedComments);
  const deleted = useFeedStore((state) => state.deletedComments);
  const saved = useSavedComments((state) => state.ids);
  return pendingCount(added, parentId, saved, deleted);
}

/** After you delete a comment: one fewer on the post (the server already has it gone). */
export function countDeleted(parentId: string): void {
  if (!isFeedLive()) return;
  changeCount(parentId, -1);
}

const FAILED = "Your comment wasn't posted. Check your connection and try again.";

function replaceAdded(key: string, id: string, saved: FeedComment): void {
  useFeedStore.setState((state) => ({
    addedComments: {
      ...state.addedComments,
      [key]: (state.addedComments[key] ?? []).map((entry) => (entry.id === id ? saved : entry)),
    },
  }));
}

function withoutAdded(key: string, id: string): void {
  useFeedStore.setState((state) => ({
    addedComments: {
      ...state.addedComments,
      [key]: (state.addedComments[key] ?? []).filter((entry) => entry.id !== id),
    },
  }));
}

/** The loaded list with the saved comment in it: at the end, or under the comment it answers. */
export function withSavedComment(
  list: readonly FeedComment[],
  saved: FeedComment,
  parentCommentId: string | null,
): FeedComment[] {
  if (!parentCommentId) return [...list, saved];
  return list.map((entry) =>
    entry.id === parentCommentId ||
    (entry.replies ?? []).some((reply) => reply.id === parentCommentId)
      ? { ...entry, replies: [...(entry.replies ?? []), saved] }
      : entry,
  );
}

function changeCount(parentId: string, by: number): void {
  const cache = useFeedCache.getState();
  const post = cache.posts[parentId] ?? findPost(parentId);
  const reel = cache.reels[parentId] ?? findReel(parentId);
  const next = (count: number) => Math.max(0, count + by);
  cache.remember({
    ...(post ? { posts: [{ ...post, commentCount: next(post.commentCount) }] } : {}),
    ...(reel ? { reels: [{ ...reel, commentCount: next(reel.commentCount) }] } : {}),
  });
}

/**
 * Sends a comment you just added (`pending`, kept under `addedKey`) on post or reel
 * `parentId`. Does nothing on the sample.
 */
export function sendComment(
  parentId: string,
  addedKey: string,
  pending: FeedComment,
  parentCommentId: string | null,
): void {
  if (!isFeedLive()) return;
  getFeedApi()
    .addComment(parentId, pending.text, parentCommentId ?? undefined)
    .then((view) => {
      const saved = toComment(view);
      const cache = useFeedCache.getState();
      cache.remember({ people: peopleInComments([view]) });
      const loaded = cache.comments[parentId];
      if (loaded) cache.setComments(parentId, withSavedComment(loaded, saved, parentCommentId));
      useSavedComments.setState((state) => ({ ids: { ...state.ids, [saved.id]: true } }));
      replaceAdded(addedKey, pending.id, saved);
      changeCount(parentId, 1);
    })
    .catch((error: unknown) => {
      withoutAdded(addedKey, pending.id);
      const message =
        isApiError(error) && error.status > 0 && error.status < 500 ? error.message : FAILED;
      notify.error({
        id: 'feed-comment-failed',
        title: message,
        phoneText: message,
        dismissLabel: 'Dismiss',
      });
    });
}

/** With the API: loads every comment on a post or reel into feed-cache, and its total. */
export function useLiveComments(parentId: string): { isLoading: boolean; total: number | null } {
  const query = useCommentsQuery(parentId, isFeedLive());
  return {
    isLoading: isFeedLive() && query.isPending && query.fetchStatus !== 'idle',
    total: query.data?.total ?? null,
  };
}

/** Comment ids in a loaded list, replies included. */
export function idsOf(list: readonly FeedComment[]): Set<string> {
  return new Set(list.flatMap((entry) => [entry.id, ...(entry.replies ?? []).map((r) => r.id)]));
}

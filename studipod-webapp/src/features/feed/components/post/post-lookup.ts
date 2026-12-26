'use client';

import type { Route } from 'next';

import { useFeedPostQuery } from '../../hooks/use-feed-queries';
import { useFeedCache } from '../../lib/feed-cache';
import { useFeedStore } from '../../lib/feed-store';
import { FEED_ROUTES, postHref, profileHref } from '../../lib/feed-routes';
import type { FeedTarget } from '../../lib/feed-ui-store';
import { findFeedPerson, findPost } from '../../lib/feed-people';
import type { FeedComment, FeedPost, FeedReel } from '../../lib/types';

/**
 * Looks up what the post screens and the safety popups act on: posts (including your own
 * new and edited ones from this visit), reels and comments, and the links Share copies.
 */

export function findReel(id: string): FeedReel | undefined {
  return useFeedCache.getState().reels[id];
}

/** A post as it is now: your edits and new posts win over what was loaded; deleted ones are gone. */
export function resolvePost(
  id: string,
  myPosts: readonly FeedPost[],
  deleted: Readonly<Record<string, true>>,
): FeedPost | undefined {
  if (deleted[id]) return undefined;
  return myPosts.find((post) => post.id === id) ?? findPost(id);
}

export function useFeedPost(id: string): FeedPost | undefined {
  const myPosts = useFeedStore((state) => state.myPosts);
  const deleted = useFeedStore((state) => state.deleted);
  // What the Feed loaded, and the post itself when it isn't loaded yet.
  const cached = useFeedCache((state) => state.posts[id]);
  useFeedPostQuery(id, !cached && !deleted[id]);
  if (deleted[id]) return undefined;
  return myPosts.find((post) => post.id === id) ?? cached;
}

/** The post page's state while it loads, or when it isn't there (404). */
export function useFeedPostState(id: string): 'ready' | 'loading' | 'missing' {
  const cached = useFeedCache((state) => state.posts[id]);
  const query = useFeedPostQuery(id, !cached);
  if (cached) return 'ready';
  if (query.isPending && query.fetchStatus !== 'idle') return 'loading';
  return query.isError ? 'missing' : 'ready';
}

/** Where a comment's replies added in this visit are kept (`addedComments` key). */
export function repliesKey(parentId: string, commentId: string): string {
  return `${parentId}#replies#${commentId}`;
}

/** A comment's own key for likes and reports: comment ids can repeat across posts. */
export function commentKey(parentId: string, commentId: string): string {
  return `${parentId}#${commentId}`;
}

type Added = Readonly<Record<string, readonly FeedComment[]>>;

/** Every comment on a post or reel, replies included, with the ones you added. */
export function allComments(parentId: string, added: Added): FeedComment[] {
  const base =
    useFeedCache.getState().comments[parentId] ??
    findPost(parentId)?.comments ??
    findReel(parentId)?.comments ??
    [];
  const top = [...base, ...(added[parentId] ?? [])];
  const replies = top.flatMap((entry) => [
    ...(entry.replies ?? []),
    ...(added[repliesKey(parentId, entry.id)] ?? []),
  ]);
  return [...top, ...replies];
}

/** Who wrote or owns what a share or report acts on. */
export function targetPersonId(
  target: FeedTarget,
  myPosts: readonly FeedPost[],
  added: Added,
): string | undefined {
  switch (target.type) {
    case 'profile':
      return findFeedPerson(target.id)?.id;
    case 'post':
      return resolvePost(target.id, myPosts, {})?.authorId;
    case 'reel':
      return findReel(target.id)?.authorId;
    case 'comment':
      return allComments(target.parentId, added).find((entry) => entry.id === target.id)?.authorId;
  }
}

/** The page a copied link opens. */
export function targetPath(target: FeedTarget): Route {
  switch (target.type) {
    case 'post':
      return postHref(target.id);
    case 'reel':
      return `${FEED_ROUTES.reels}?reel=${encodeURIComponent(target.id)}` as Route;
    case 'profile':
      return profileHref(target.id);
    case 'comment':
      return findReel(target.parentId)
        ? (`${FEED_ROUTES.reels}?reel=${encodeURIComponent(target.parentId)}` as Route)
        : postHref(target.parentId);
  }
}

export function targetUrl(target: FeedTarget): string {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return `${origin}${targetPath(target)}`;
}

/**
 * Copies text with the Clipboard API, falling back to a hidden text area where the API is
 * missing or refused (older browsers, pages not served over https). True when it worked.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Refused (no permission or no focus): try the fallback below.
  }
  return copyWithTextArea(text);
}

function copyWithTextArea(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  // Inside an open modal dialog, the body is inert: put it in the top-most dialog instead.
  const dialogs = document.querySelectorAll('dialog[open]');
  const host = dialogs[dialogs.length - 1] ?? document.body;
  host.appendChild(area);
  area.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';

import { isFeedLive } from '../../api';
import { useCommentsQuery } from '../../hooks/use-feed-queries';
import { useFeedCache } from '../../lib/feed-cache';
import { useFeedStore } from '../../lib/feed-store';
import { ME_ID } from '../../lib/sample-feed';
import type { FeedComment, FeedReel } from '../../lib/types';
import { reelCommentTotal, replyKey, sampleReelComments } from './reel-data';

type ProgressOptions = {
  durationMs: number;
  /** Whether this reel is the one on screen; leaving it starts it again from zero. */
  isActive: boolean;
  isPlaying: boolean;
  /** Runs each time the reel reaches its end. */
  onEnd: () => void;
};

/**
 * The thin progress line of a playing reel (the sample reels are stills, so this stands in
 * for the video's time). It grows with a transform scaleX every frame while playing, holds
 * still while paused, and empties when the reel leaves the screen. Driven by the clock, not a
 * CSS animation, so reduced motion (which shortens animations) never skips a reel.
 */
export function useReelProgress(
  barRef: RefObject<HTMLElement | null>,
  { durationMs, isActive, isPlaying, onEnd }: ProgressOptions,
): void {
  const elapsed = useRef(0);
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  });

  useEffect(() => {
    if (isActive) return;
    elapsed.current = 0;
    if (barRef.current) barRef.current.style.transform = 'scaleX(0)';
  }, [isActive, barRef]);

  useEffect(() => {
    if (!isActive || !isPlaying) return undefined;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      elapsed.current += Math.max(0, now - last);
      last = now;
      const ratio = Math.min(1, elapsed.current / durationMs);
      if (barRef.current) barRef.current.style.transform = `scaleX(${ratio})`;
      if (ratio >= 1) {
        elapsed.current = 0;
        onEndRef.current();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isActive, isPlaying, durationMs, barRef]);
}

/**
 * Keeps a panel mounted while it plays its closing animation: `isMounted` stays true for
 * `exitMs` after `isOpen` turns false, with `isClosing` true in that time.
 */
export function usePresence(
  isOpen: boolean,
  exitMs: number,
): { isMounted: boolean; isClosing: boolean } {
  const [isMounted, setIsMounted] = useState(isOpen);
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (isOpen) setIsMounted(true);
  }
  useEffect(() => {
    if (isOpen || !isMounted) return undefined;
    const timer = window.setTimeout(() => setIsMounted(false), exitMs);
    return () => window.clearTimeout(timer);
  }, [isOpen, isMounted, exitMs]);
  return { isMounted: isOpen || isMounted, isClosing: !isOpen && isMounted };
}

const subscribeNever = () => () => undefined;

/** True once the page runs in the browser (full-screen layers attach to document.body). */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

export type ReelThread = {
  comment: FeedComment;
  replies: readonly FeedComment[];
  isYours: boolean;
};

export type ReelCommentsLoad = {
  /** The full list is on its way (the panel shows a loading line). */
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
};

const NO_COMMENTS: readonly FeedComment[] = [];

/**
 * With the API: the reel's comments oldest first, each with its replies, without the ones
 * you deleted. The full list loads only when `isLoading` asks for it (the panel is open);
 * until then the count is the reel's own.
 */
function useLiveReelComments(reel: FeedReel, shouldLoad: boolean) {
  const deleted = useFeedStore((state) => state.deletedComments);
  const query = useCommentsQuery(reel.id, shouldLoad && reel.id !== '');
  const loaded = useFeedCache((state) => state.comments[reel.id]);
  const list = loaded ?? (shouldLoad ? NO_COMMENTS : reel.comments);
  const threads: ReelThread[] = list
    .filter((comment) => !deleted[comment.id])
    .map((comment) => ({
      comment,
      replies: (comment.replies ?? []).filter((reply) => !deleted[reply.id]),
      isYours: comment.authorId === ME_ID,
    }));
  const shown = threads.reduce((sum, thread) => sum + 1 + thread.replies.length, 0);
  const total = loaded ? shown : Math.max(0, reel.commentCount);
  const load: ReelCommentsLoad = {
    isLoading: shouldLoad && !loaded && query.isPending,
    isError: shouldLoad && !loaded && query.isError,
    retry: () => void query.refetch(),
  };
  return { threads, total, load };
}

/**
 * A reel's comments as the panel shows them: yours first (newest first), then the sample
 * ones, each with its replies (the sample's, then yours). Deleted ones are left out.
 * `hasNoSample` shows the "No comments yet" state with the sample comments taken away.
 * With the API, `shouldLoad` fetches the full list (only the open panel needs it).
 */
export function useReelComments(reel: FeedReel, hasNoSample = false, shouldLoad = false) {
  const live = useLiveReelComments(reel, isFeedLive() && shouldLoad);
  const added = useFeedStore((state) => state.addedComments);
  const deleted = useFeedStore((state) => state.deletedComments);
  if (isFeedLive()) return live;
  const sample = hasNoSample ? [] : sampleReelComments(reel);
  const yours = [...(added[reel.id] ?? [])].reverse().filter((entry) => !deleted[entry.id]);

  const withReplies = (comment: FeedComment, isYours: boolean): ReelThread => {
    const mine = (added[replyKey(reel.id, comment.id)] ?? []).filter((entry) => !deleted[entry.id]);
    return { comment, replies: [...(comment.replies ?? []), ...mine], isYours };
  };

  const threads = [
    ...yours.map((comment) => withReplies(comment, true)),
    ...sample.map((comment) => withReplies(comment, false)),
  ];
  const yourReplies = threads.reduce(
    (total, thread) => total + thread.replies.filter((entry) => entry.authorId === ME_ID).length,
    0,
  );
  const total = reelCommentTotal(reel, sample.length, yours.length + yourReplies);
  const load: ReelCommentsLoad = { isLoading: false, isError: false, retry: () => undefined };
  return { threads, total, load };
}

'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';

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

/**
 * A reel's comments as the panel shows them: yours first (newest first), then the sample
 * ones, each with its replies (the sample's, then yours). Deleted ones are left out.
 * `hasNoSample` shows the "No comments yet" state with the sample comments taken away.
 */
export function useReelComments(reel: FeedReel, hasNoSample = false) {
  const added = useFeedStore((state) => state.addedComments);
  const deleted = useFeedStore((state) => state.deletedComments);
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
  return { threads, total };
}

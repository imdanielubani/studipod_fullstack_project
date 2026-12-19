'use client';

import { useEffect, useRef, useState } from 'react';

/** How often a photo's bar moves along. */
const TICK_MS = 100;

type StoryClockOptions = {
  /** Changes for each story, so its bar starts again from empty. */
  storyKey: string;
  /** How long the story shows; null while a video sets its own pace. */
  durationMs: number | null;
  isRunning: boolean;
  onDone: () => void;
};

/**
 * A photo's progress, 0 to 1: it moves while the story is running (not paused or held), and
 * `onDone` moves on once it fills. Videos report their own progress instead (durationMs null).
 */
export function useStoryClock({ storyKey, durationMs, isRunning, onDone }: StoryClockOptions) {
  const [elapsed, setElapsed] = useState({ key: storyKey, ms: 0 });
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  // A new story starts its bar from empty.
  const ms = elapsed.key === storyKey ? elapsed.ms : 0;
  if (elapsed.key !== storyKey) setElapsed({ key: storyKey, ms: 0 });

  useEffect(() => {
    if (!isRunning || durationMs === null) return undefined;
    const timer = window.setInterval(() => {
      setElapsed((current) => ({
        key: current.key,
        ms: Math.min(durationMs, current.ms + TICK_MS),
      }));
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [isRunning, durationMs, storyKey]);

  const isFull = durationMs !== null && ms >= durationMs;
  useEffect(() => {
    if (isFull) onDoneRef.current();
  }, [isFull, storyKey]);

  return durationMs === null ? 0 : Math.min(1, ms / durationMs);
}

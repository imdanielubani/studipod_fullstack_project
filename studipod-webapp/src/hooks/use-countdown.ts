import { useEffect, useState } from 'react';

const TICK_MS = 1_000;

function secondsUntil(target: number): number {
  return Math.max(0, Math.ceil((target - Date.now()) / TICK_MS));
}

/**
 * Whole seconds left until `target` (epoch ms), ticking every second; 0 once it passes.
 * Returns null when there is no target, and also for the first render after the target
 * changes (before the first tick), so callers never act on the previous target's value.
 */
export function useCountdown(target: number | null): number | null {
  const [state, setState] = useState<{ target: number; seconds: number } | null>(null);

  useEffect(() => {
    if (target === null) return undefined;
    const tick = () => setState({ target, seconds: secondsUntil(target) });
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, TICK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [target]);

  return target !== null && state?.target === target ? state.seconds : null;
}

/** 892 → "14:52"; 42 → "0:42". */
export function formatMinutesSeconds(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

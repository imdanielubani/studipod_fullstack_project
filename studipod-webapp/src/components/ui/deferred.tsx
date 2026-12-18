'use client';

import { useDeferredValue, type ReactNode } from 'react';

type DeferredProps = {
  children: ReactNode;
  /** Shown for the first frame (nothing by default): keep it light and the same size. */
  fallback?: ReactNode;
};

/**
 * Mounts `fallback` first and `children` in a background render right after, which React can
 * interrupt. A popup that puts its long list in here paints its frame on the first frame, so
 * its opening motion starts at once and the list follows a frame later.
 */
export function Deferred({ children, fallback = null }: DeferredProps) {
  const isReady = useDeferredValue(true, false);
  return isReady ? children : fallback;
}

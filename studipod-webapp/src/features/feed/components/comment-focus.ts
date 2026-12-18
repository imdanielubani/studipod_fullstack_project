'use client';

import { useEffect, useRef, useState } from 'react';

/** How long a comment opened from a notification stays highlighted before it settles back. */
export const COMMENT_HIGHLIGHT_MS = 1500;

/**
 * Classes for the highlight: the background eases in over 200ms and back the same way. The
 * comment itself never fades; with reduced motion the colour simply switches on and off.
 */
export const COMMENT_HIGHLIGHT_TRANSITION =
  'transition-[background-color] duration-200 ease-out motion-reduce:transition-none';

/**
 * The comment a notification links to (`?comment=<id>`): once it is on screen it scrolls into
 * view and is highlighted briefly, once when it appears. A missing comment does nothing.
 */
export function useCommentFocus<T extends HTMLElement>(isTarget: boolean) {
  const ref = useRef<T>(null);
  const [isHighlighted, setIsHighlighted] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!isTarget || !node) return undefined;
    const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    node.scrollIntoView({ block: 'center', behavior: isReduced ? 'auto' : 'smooth' });
    // Next frame, so the background eases in from none.
    const frame = window.requestAnimationFrame(() => setIsHighlighted(true));
    const timer = window.setTimeout(() => setIsHighlighted(false), COMMENT_HIGHLIGHT_MS);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [isTarget]);

  return { ref, isHighlighted };
}

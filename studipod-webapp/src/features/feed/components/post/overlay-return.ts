'use client';

import { useState } from 'react';
import { create } from 'zustand';

import { useFeedOverlay, useFeedUi, type FeedOverlay } from '../../lib/feed-ui-store';

/**
 * Only one Feed overlay is the open one, so a popup opened from the post viewer (Send,
 * Report, Liked by) takes over. This remembers the viewer so it stays on screen behind the
 * popup and is the open one again when the popup closes.
 */
const useReturnStore = create<{ returnTo: FeedOverlay | null }>(() => ({ returnTo: null }));

/** Opens `next` and comes back to `returnTo` when `next` is dismissed. */
export function openOver(next: FeedOverlay, returnTo: FeedOverlay): void {
  useReturnStore.setState({ returnTo });
  useFeedUi.getState().open(next);
}

/** Opens `next` without coming back to anything. */
export function openFresh(next: FeedOverlay): void {
  useReturnStore.setState({ returnTo: null });
  useFeedUi.getState().open(next);
}

/**
 * Closes the open overlay. When it was opened over the viewer, the viewer comes back,
 * unless `isFinal` (a block or delete, after which the post is gone).
 */
export function closeOverlay({ isFinal = false }: { isFinal?: boolean } = {}): void {
  const { returnTo } = useReturnStore.getState();
  useReturnStore.setState({ returnTo: null });
  if (returnTo && !isFinal) useFeedUi.getState().open(returnTo);
  else useFeedUi.getState().close();
}

/**
 * The viewer a popup was opened over (Send, Report), while that popup is open: the viewer
 * stays on screen behind it instead of closing, and is still there when the popup closes.
 */
export function useViewerBehind(): Extract<FeedOverlay, { kind: 'viewer' }> | null {
  const current = useFeedUi((state) => state.overlay);
  const returnTo = useReturnStore((state) => state.returnTo);
  if (!current || current.kind === 'viewer' || returnTo?.kind !== 'viewer') return null;
  return returnTo;
}

/**
 * The open overlay of this kind, and the last one shown, so a popup keeps its content
 * while its closing animation plays.
 */
export function useOverlaySnapshot<K extends FeedOverlay['kind']>(kind: K) {
  const overlay = useFeedOverlay(kind);
  const [last, setLast] = useState(overlay);
  if (overlay && overlay !== last) setLast(overlay);
  return { overlay, shown: overlay ?? last };
}

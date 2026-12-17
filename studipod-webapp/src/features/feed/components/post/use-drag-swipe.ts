'use client';

import { useRef, type MouseEvent, type PointerEvent, type RefObject } from 'react';

/** How far the pointer must travel before a press counts as a drag, not a tap. */
const DRAG_START_PX = 6;
/** How far a drag must go (as a share of the width) to move to the next photo. */
const SWIPE_SHARE = 0.18;

type DragSwipe = {
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (event: PointerEvent<HTMLDivElement>) => void;
  /** Swallows the click that ends a drag, so dragging never also opens the post. */
  onClickCapture: (event: MouseEvent<HTMLDivElement>) => void;
};

/**
 * Lets a mouse drag the photos sideways like a finger does. Touch and trackpads already
 * scroll the track natively; a mouse cannot, so this follows the pointer, then settles on
 * the previous, same or next photo depending on how far and which way it was dragged.
 */
export function useDragSwipe(
  trackRef: RefObject<HTMLDivElement | null>,
  index: number,
  total: number,
  goTo: (next: number) => void,
): DragSwipe {
  const drag = useRef<{ x: number; left: number; from: number; isDragging: boolean } | null>(null);
  const justDragged = useRef(false);

  const finish = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    const track = trackRef.current;
    drag.current = null;
    if (!state || !track) return;
    track.style.scrollSnapType = '';
    if (!state.isDragging) return;
    justDragged.current = true;
    const moved = event.clientX - state.x;
    const threshold = track.clientWidth * SWIPE_SHARE;
    // From the photo the drag started on: the pager moves while dragging, so index has too.
    if (moved <= -threshold) goTo(state.from + 1);
    else if (moved >= threshold) goTo(state.from - 1);
    else goTo(state.from);
  };

  return {
    onPointerDown: (event) => {
      if (event.pointerType !== 'mouse' || event.button !== 0 || total < 2) return;
      const track = trackRef.current;
      if (!track) return;
      justDragged.current = false;
      drag.current = { x: event.clientX, left: track.scrollLeft, from: index, isDragging: false };
    },
    onPointerMove: (event) => {
      const state = drag.current;
      const track = trackRef.current;
      if (!state || !track) return;
      const moved = event.clientX - state.x;
      if (!state.isDragging) {
        if (Math.abs(moved) < DRAG_START_PX) return;
        state.isDragging = true;
        track.setPointerCapture(event.pointerId);
        // Snapping fights a hand-driven scroll; it comes back when the drag ends.
        track.style.scrollSnapType = 'none';
      }
      track.scrollLeft = state.left - moved;
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onClickCapture: (event) => {
      if (!justDragged.current) return;
      justDragged.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}

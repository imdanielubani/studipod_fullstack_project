'use client';

import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

/** How long a finger rests on a message or a conversation before its actions open. */
export const LONG_PRESS_MS = 450;
/** A finger that moves further than this is scrolling, not holding. */
export const LONG_PRESS_MOVE_PX = 10;
/** After the finger lifts from a hold, how long a stray click is still swallowed. */
const CLICK_GUARD_MS = 400;

/**
 * After a hold the browser may still send a click where the finger lifts, which by then can
 * be the popup that opened under it. The next click anywhere is swallowed, until a new touch
 * starts or a moment after the finger lifts.
 */
function swallowNextClick(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
    window.removeEventListener('click', swallow, true);
    window.removeEventListener('pointerdown', stop, true);
    window.removeEventListener('pointerup', lifted, true);
  };
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    stop();
  };
  const lifted = () => {
    clearTimeout(timer);
    timer = setTimeout(stop, CLICK_GUARD_MS);
  };
  window.addEventListener('click', swallow, true);
  window.addEventListener('pointerdown', stop, true);
  window.addEventListener('pointerup', lifted, true);
}

type LongPressOptions = {
  /**
   * What the browser's own context menu does: `open` runs the action (a right click on a
   * message on phones), `suppress` only keeps the browser's menu away after a touch hold.
   */
  contextMenu?: 'open' | 'suppress';
};

/**
 * Press and hold on touch screens (fingers and pens; a mouse never holds). Scrolling, lifting
 * the finger early or sliding off cancels it. After a hold, the click the browser may still
 * send is swallowed, so a held link doesn't also open (nor the popup item under the finger).
 * Without `onLongPress` the handlers do nothing.
 */
export function useLongPress(
  onLongPress: (() => void) | undefined,
  options: LongPressOptions = {},
) {
  const contextMenu = options.contextMenu ?? 'suppress';
  const callbackRef = useRef(onLongPress);
  useEffect(() => {
    callbackRef.current = onLongPress;
  });
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);

  const cancel = () => {
    clearTimeout(timerRef.current);
    timerRef.current = undefined;
    startRef.current = null;
  };
  useEffect(() => () => clearTimeout(timerRef.current), []);

  const isEnabled = onLongPress !== undefined;

  return {
    isEnabled,
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        firedRef.current = false;
        if (!callbackRef.current || event.pointerType === 'mouse' || !event.isPrimary) return;
        cancel();
        startRef.current = { x: event.clientX, y: event.clientY };
        timerRef.current = setTimeout(() => {
          timerRef.current = undefined;
          startRef.current = null;
          firedRef.current = true;
          swallowNextClick();
          callbackRef.current?.();
        }, LONG_PRESS_MS);
      },
      onPointerMove: (event: PointerEvent) => {
        const start = startRef.current;
        if (!start) return;
        const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
        if (moved > LONG_PRESS_MOVE_PX) cancel();
      },
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerCancel: cancel,
      onContextMenu: (event: MouseEvent) => {
        if (!callbackRef.current) return;
        const isHolding = firedRef.current || timerRef.current !== undefined;
        if (contextMenu === 'suppress' && !isHolding) return;
        event.preventDefault();
        if (isHolding) return;
        firedRef.current = true;
        callbackRef.current();
      },
    },
  };
}

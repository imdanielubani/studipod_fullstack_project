'use client';

import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';

/** Dragged further than this, the sheet closes when let go. */
const CLOSE_DISTANCE_PX = 96;
/** A quick flick down closes it too (pixels per millisecond). */
const CLOSE_SPEED = 0.6;
const SETTLE = 'translate 220ms cubic-bezier(0.32, 0.72, 0, 1)';

type Drag = { pointerId: number; startY: number; lastY: number; lastTime: number; speed: number };

/**
 * A bottom sheet that can be dragged down by its handle (the grabber and the header) and
 * closes when pulled far enough or flicked; otherwise it springs back. Taps on the header's
 * buttons are left alone. Off when `isEnabled` is false (the desktop side panels).
 */
export function useSheetDrag(onClose: () => void, isEnabled: boolean) {
  const drag = useRef<Drag | null>(null);
  const [offset, setOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const end = (event: PointerEvent<HTMLElement>, isCancelled: boolean) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    setIsDragging(false);
    const distance = Math.max(0, event.clientY - current.startY);
    if (!isCancelled && (distance > CLOSE_DISTANCE_PX || current.speed > CLOSE_SPEED)) {
      onClose();
      return;
    }
    setOffset(0);
  };

  const handleProps = isEnabled
    ? {
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
          if (event.button !== 0 || drag.current) return;
          if ((event.target as Element).closest('button, a, input, textarea')) return;
          drag.current = {
            pointerId: event.pointerId,
            startY: event.clientY,
            lastY: event.clientY,
            lastTime: event.timeStamp,
            speed: 0,
          };
          event.currentTarget.setPointerCapture?.(event.pointerId);
          setIsDragging(true);
        },
        onPointerMove: (event: PointerEvent<HTMLElement>) => {
          const current = drag.current;
          if (!current || current.pointerId !== event.pointerId) return;
          const elapsed = Math.max(1, event.timeStamp - current.lastTime);
          current.speed = (event.clientY - current.lastY) / elapsed;
          current.lastY = event.clientY;
          current.lastTime = event.timeStamp;
          setOffset(Math.max(0, event.clientY - current.startY));
        },
        onPointerUp: (event: PointerEvent<HTMLElement>) => end(event, false),
        onPointerCancel: (event: PointerEvent<HTMLElement>) => end(event, true),
        style: { touchAction: 'none' } as CSSProperties,
      }
    : undefined;

  const sheetStyle: CSSProperties | undefined = isEnabled
    ? { translate: `0 ${offset}px`, transition: isDragging ? 'none' : SETTLE }
    : undefined;

  return { handleProps, sheetStyle, isDraggable: isEnabled };
}

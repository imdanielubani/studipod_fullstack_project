'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';

import { MAX_ZOOM, type Crop, type DraftMedia } from './composer-model';

const KEY_STEP = 4;
const ZOOM_STEP = 0.1;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** A new crop after moving by a fraction of the frame (dragging right shows more of the left). */
export function nudgeCrop(crop: Crop, dxPercent: number, dyPercent: number): Crop {
  const speed = 1 / crop.zoom;
  return {
    ...crop,
    x: clamp(crop.x - dxPercent * speed, 0, 100),
    y: clamp(crop.y - dyPercent * speed, 0, 100),
  };
}

export function zoomCrop(crop: Crop, delta: number): Crop {
  return { ...crop, zoom: clamp(Math.round((crop.zoom + delta) * 100) / 100, 1, MAX_ZOOM) };
}

type CropFrameProps = {
  item: DraftMedia;
  index: number;
  onChange: (crop: Crop) => void;
};

/**
 * The photo inside the chosen size, with rule-of-thirds lines. The crop is kept as the
 * photo's position (0 to 100 across and down) and zoom (1 to 3), so the photo always fills
 * the frame. It is a focusable control: arrows move, plus and minus zoom.
 */
export function CropFrame({ item, index, onChange }: CropFrameProps) {
  const t = useTranslations('Feed.Composer.crop');
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const cropRef = useRef(item.crop);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    cropRef.current = item.crop;
    onChangeRef.current = onChange;
  });

  // The wheel zooms; it needs a non-passive listener so the page behind doesn't scroll.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      onChangeRef.current(zoomCrop(cropRef.current, event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
    };
    frame.addEventListener('wheel', onWheel, { passive: false });
    return () => frame.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    const frame = frameRef.current;
    if (!start || !frame) return;
    const rect = frame.getBoundingClientRect();
    const dx = ((event.clientX - start.x) / Math.max(1, rect.width)) * 100;
    const dy = ((event.clientY - start.y) / Math.max(1, rect.height)) * 100;
    drag.current = { x: event.clientX, y: event.clientY };
    onChange(nudgeCrop(item.crop, dx, dy));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [KEY_STEP, 0],
      ArrowRight: [-KEY_STEP, 0],
      ArrowUp: [0, KEY_STEP],
      ArrowDown: [0, -KEY_STEP],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      onChange(nudgeCrop(item.crop, move[0], move[1]));
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      onChange(zoomCrop(item.crop, ZOOM_STEP));
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      onChange(zoomCrop(item.crop, -ZOOM_STEP));
    }
  };

  const src = item.kind === 'photo' ? item.src : item.poster;
  const position = `${item.crop.x}% ${item.crop.y}%`;

  return (
    <div
      ref={frameRef}
      role="application"
      tabIndex={0}
      aria-label={t('frame', { kind: item.kind, index: index + 1 })}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onKeyDown={onKeyDown}
      className="absolute inset-0 cursor-grab touch-none overflow-hidden bg-black select-none focus-visible:shadow-focus focus-visible:outline-none active:cursor-grabbing"
    >
      {src ? (
        // A local preview of the chosen file: next/image can't load object URLs.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          draggable={false}
          className="size-full object-cover transition-transform duration-75 ease-out"
          style={{
            objectPosition: position,
            transformOrigin: position,
            transform: `scale(${item.crop.zoom})`,
          }}
        />
      ) : null}
      <span aria-hidden className="pointer-events-none absolute inset-0">
        <span className="absolute inset-y-0 left-1/3 w-px bg-white/40" />
        <span className="absolute inset-y-0 left-2/3 w-px bg-white/40" />
        <span className="absolute inset-x-0 top-1/3 h-px bg-white/40" />
        <span className="absolute inset-x-0 top-2/3 h-px bg-white/40" />
      </span>
    </div>
  );
}

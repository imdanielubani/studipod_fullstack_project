'use client';

import { useTranslations } from 'next-intl';
import { useRef, type CSSProperties, type KeyboardEvent, type Ref } from 'react';

import { cn } from '@/lib/utilities/cn';

import { formatDuration } from './composer-model';
import { clampTrim, STRIP_COUNT } from './reel-draft';

type TrimSliderProps = {
  duration: number;
  start: number;
  end: number;
  onChange: (start: number, end: number) => void;
  /** Stills read from the video; sample videos repeat their poster. */
  frames: readonly string[] | null;
  poster: string;
  /** Light text on the phone editor's dark page. */
  isOnDark?: boolean;
  startRef?: Ref<HTMLSpanElement>;
};

const KEY_STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageDown: -5,
  PageUp: 5,
};

/**
 * The trim strip (design 20B · Feed, New reel, edit): the video's frames with the kept part
 * outlined in amber. Each end is a slider: drag it, or use the arrow keys (a second), Page
 * Up and Page Down (five seconds), Home and End. Reels can be up to 90 seconds.
 */
export function TrimSlider({
  duration,
  start,
  end,
  onChange,
  frames,
  poster,
  isOnDark = false,
  startRef,
}: TrimSliderProps) {
  const t = useTranslations('Feed.ReelComposer');
  const trackRef = useRef<HTMLDivElement>(null);
  const safeDuration = Math.max(duration, 0.1);
  const left = (start / safeDuration) * 100;
  const right = 100 - (end / safeDuration) * 100;

  const set = (which: 'start' | 'end', seconds: number) => {
    const next = clampTrim(
      duration,
      which === 'start' ? seconds : start,
      which === 'end' ? seconds : end,
      which,
    );
    onChange(next.start, next.end);
  };

  const timeAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return Math.round(((clientX - rect.left) / rect.width) * duration);
  };

  const onKeyDown = (which: 'start' | 'end') => (event: KeyboardEvent<HTMLSpanElement>) => {
    const current = which === 'start' ? start : end;
    let next: number | null = null;
    if (event.key in KEY_STEPS) next = current + (KEY_STEPS[event.key] ?? 0);
    if (event.key === 'Home') next = which === 'start' ? 0 : start;
    if (event.key === 'End') next = which === 'end' ? duration : end;
    if (next === null) return;
    event.preventDefault();
    set(which, next);
  };

  const strip =
    frames && frames.length > 0 ? frames : Array.from({ length: STRIP_COUNT }, () => poster);

  return (
    <div className="flex flex-col gap-2">
      <div ref={trackRef} className="relative h-14 touch-none select-none">
        <div aria-hidden className="absolute inset-0 flex overflow-hidden rounded-md">
          {strip.map((frame, index) => (
            // Stills of the chosen video, drawn on this device.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={index}
              src={frame}
              alt=""
              draggable={false}
              className="h-full min-w-0 flex-1 object-cover"
              style={
                frames
                  ? undefined
                  : { objectPosition: `${(index / (strip.length - 1)) * 100}% 50%` }
              }
            />
          ))}
        </div>
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 rounded-l-md bg-black/55"
          style={{ width: `${left}%` }}
        />
        <span
          aria-hidden
          className="absolute inset-y-0 right-0 rounded-r-md bg-black/55"
          style={{ width: `${right}%` }}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 rounded-md border-[3px] border-[#f5b300]"
          style={{ left: `${left}%`, right: `${right}%` }}
        />
        <TrimHandle
          handleRef={startRef}
          label={t('trimStart')}
          value={start}
          duration={duration}
          onKeyDown={onKeyDown('start')}
          onDragTo={(clientX) => set('start', timeAt(clientX))}
          className="-translate-x-1/2"
          style={{ left: `${left}%` }}
        />
        <TrimHandle
          label={t('trimEnd')}
          value={end}
          duration={duration}
          onKeyDown={onKeyDown('end')}
          onDragTo={(clientX) => set('end', timeAt(clientX))}
          className="translate-x-1/2"
          style={{ right: `${right}%` }}
        />
      </div>
      <p
        className={cn('text-caption', isOnDark ? 'text-white/80' : 'text-fg-secondary')}
        aria-live="polite"
      >
        {t('trimSummary', {
          start: formatDuration(start),
          end: formatDuration(end),
          total: formatDuration(duration),
        })}
      </p>
    </div>
  );
}

type TrimHandleProps = {
  label: string;
  value: number;
  duration: number;
  onKeyDown: (event: KeyboardEvent<HTMLSpanElement>) => void;
  onDragTo: (clientX: number) => void;
  className: string;
  style: CSSProperties;
  handleRef?: Ref<HTMLSpanElement>;
};

/** One amber end of the trim window: a slider you can drag or move with the keyboard. */
function TrimHandle({
  label,
  value,
  duration,
  onKeyDown,
  onDragTo,
  className,
  style,
  handleRef,
}: TrimHandleProps) {
  const isDragging = useRef(false);
  return (
    <span
      ref={handleRef}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(value)}
      aria-valuetext={formatDuration(value)}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        isDragging.current = true;
      }}
      onPointerMove={(event) => {
        if (isDragging.current) onDragTo(event.clientX);
      }}
      onPointerUp={() => {
        isDragging.current = false;
      }}
      className={cn(
        'absolute inset-y-0 z-10 w-4 cursor-ew-resize rounded-sm bg-[#f5b300] focus-visible:shadow-focus focus-visible:outline-none',
        className,
      )}
      style={style}
    />
  );
}

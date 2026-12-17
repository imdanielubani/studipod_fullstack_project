'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utilities/cn';

import { formatDuration } from './composer-model';
import { COVER_COUNT, coverTime, nearestFrame, type ReelDraft } from './reel-draft';

/** A still for the cover choice: a frame read from the file, or the sample's poster. */
export type CoverStill = { src: string; position?: string; time: number };

export function coverStills(
  draft: ReelDraft,
  frames: readonly string[] | null,
): readonly CoverStill[] {
  const video = draft.video;
  if (!video) return [];
  return Array.from({ length: COVER_COUNT }, (_, index) => {
    const time = coverTime(draft, index);
    const frame = nearestFrame(frames, video.durationSeconds, time);
    return frame
      ? { src: frame, time }
      : { src: video.poster, position: `${(index / (COVER_COUNT - 1)) * 100}% 50%`, time };
  });
}

function Still({ still, className }: { still: CoverStill; className?: string }) {
  return (
    // A still of the chosen video, drawn on this device.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={still.src}
      alt=""
      draggable={false}
      className={cn('size-full object-cover', className)}
      style={still.position ? { objectPosition: still.position } : undefined}
    />
  );
}

type ReelPreviewProps = {
  draft: ReelDraft;
  cover: CoverStill | undefined;
  className?: string;
  /** The phone editor shows it without rounding or the play button. */
  isBare?: boolean;
};

/**
 * The reel at 9:16: the cover until it plays, then the trimmed part of the video on a loop
 * (muted when Sound is off). Sample videos have no file and show their still.
 */
export function ReelPreview({ draft, cover, className, isBare = false }: ReelPreviewProps) {
  const t = useTranslations('Feed.ReelComposer');
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const src = draft.video?.src ?? null;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    const onTime = () => {
      if (video.currentTime >= draft.end || video.currentTime < draft.start)
        video.currentTime = draft.start;
    };
    video.addEventListener('timeupdate', onTime);
    return () => video.removeEventListener('timeupdate', onTime);
  }, [draft.start, draft.end]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying) {
      video.pause();
      setIsPlaying(false);
      return;
    }
    video.currentTime = draft.start;
    void video.play().then(
      () => setIsPlaying(true),
      () => setIsPlaying(false),
    );
  };

  return (
    <div
      className={cn(
        'relative aspect-[9/16] overflow-hidden bg-black',
        !isBare && 'rounded-lg',
        className,
      )}
    >
      {cover ? <Still still={cover} className={cn(isPlaying && 'invisible')} /> : null}
      {src ? (
        <video
          ref={videoRef}
          src={src}
          muted={draft.isMuted}
          playsInline
          preload="metadata"
          aria-label={t('previewAlt')}
          className={cn('absolute inset-0 size-full object-cover', !isPlaying && 'invisible')}
        />
      ) : null}
      {src && !isBare ? (
        <button
          type="button"
          onClick={toggle}
          aria-label={isPlaying ? t('pause') : t('play')}
          className="absolute inset-0 grid cursor-pointer place-items-center focus-visible:shadow-focus focus-visible:outline-none"
        >
          <span
            className={cn(
              'grid size-12 place-items-center rounded-full bg-black/55 text-white transition-opacity duration-200 ease-out',
              isPlaying && 'opacity-0',
            )}
          >
            {isPlaying ? (
              <span aria-hidden className="flex gap-1">
                <span className="h-4 w-1 rounded-[1.5px] bg-white" />
                <span className="h-4 w-1 rounded-[1.5px] bg-white" />
              </span>
            ) : (
              <span
                aria-hidden
                className="ml-0.5 block size-0 border-y-[8px] border-l-[13px] border-y-transparent border-l-white"
              />
            )}
          </span>
        </button>
      ) : null}
    </div>
  );
}

type CoverPickerProps = {
  stills: readonly CoverStill[];
  selected: number;
  onSelect: (index: number) => void;
};

/** Five frames to pick the cover from; the chosen one has a brand outline. */
export function CoverPicker({ stills, selected, onSelect }: CoverPickerProps) {
  const t = useTranslations('Feed.ReelComposer');
  return (
    <div role="radiogroup" aria-label={t('cover')} className="flex gap-2">
      {stills.map((still, index) => {
        const isOn = index === selected;
        return (
          <button
            key={index}
            type="button"
            role="radio"
            aria-checked={isOn}
            aria-label={t('coverChoice', { time: formatDuration(still.time) })}
            tabIndex={isOn ? 0 : -1}
            onClick={() => onSelect(index)}
            onKeyDown={(event) => {
              const delta =
                event.key === 'ArrowRight' || event.key === 'ArrowDown'
                  ? 1
                  : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                    ? -1
                    : 0;
              if (!delta) return;
              event.preventDefault();
              const next = (index + delta + stills.length) % stills.length;
              onSelect(next);
              (
                event.currentTarget.parentElement?.children[next] as HTMLElement | undefined
              )?.focus();
            }}
            className={cn(
              'h-[60px] w-[34px] cursor-pointer overflow-hidden rounded-md ring-offset-2 transition-shadow duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none md:h-16 md:w-9',
              isOn ? 'ring-2 ring-focus' : 'opacity-80 hover:opacity-100',
            )}
          >
            <Still still={still} />
          </button>
        );
      })}
    </div>
  );
}

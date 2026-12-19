'use client';

import { ImageIcon, ImageOff, Play } from 'lucide-react';
import Image from 'next/image';
import { useRef, useState } from 'react';

import { cn } from '@/lib/utils';

import type { FeedMedia, FeedVideo } from '../../api/contract';

/**
 * The photos and videos a moderator reviews: small tiles in Evidence, and the full photos
 * and the reel player in "Open in feed". Links are signed and last a few minutes; a link
 * that has run out shows "Couldn’t load" until the page is opened again.
 */

const STRIP_MAX = 4;

function Unavailable({ label }: { label: string }) {
  return (
    <div className="flex size-full flex-col items-center justify-center gap-1 bg-canvas p-2 text-center text-caption text-fg-secondary">
      <ImageOff aria-hidden className="size-4" />
      <span>{label}</span>
    </div>
  );
}

function Still({
  src,
  alt,
  sizes,
  contain = false,
}: {
  src: string | null;
  alt: string;
  sizes: string;
  contain?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <Unavailable label={src ? 'Couldn’t load' : 'No file'} />;
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      // Signed private links: the image optimiser can't fetch them, and they change.
      unoptimized
      draggable={false}
      onError={() => setFailed(true)}
      className={contain ? 'object-contain' : 'object-cover'}
    />
  );
}

/** Small tiles under the evidence text. Opening one shows the item as candidates see it. */
export function MediaStrip({
  media,
  video,
  onOpen,
}: {
  media: readonly FeedMedia[];
  video: FeedVideo | null;
  onOpen: () => void;
}) {
  const tiles: {
    id: string;
    still: string | null;
    alt: string;
    isVideo: boolean;
    isRemoved: boolean;
  }[] = video
    ? [{ id: 'reel', still: video.posterUrl, alt: 'Reel cover', isVideo: true, isRemoved: false }]
    : media.map((item, index) => ({
        id: item.id,
        still: item.kind === 'video' ? item.posterUrl : item.url,
        alt: item.alt ?? `Photo ${index + 1}`,
        isVideo: item.kind === 'video',
        isRemoved: item.isRemoved,
      }));
  if (tiles.length === 0) return null;
  const shown = tiles.slice(0, STRIP_MAX);
  const more = tiles.length - shown.length;
  return (
    <ul className="mt-1 flex flex-wrap gap-2" aria-label="Photos and videos">
      {shown.map((tile, index) => (
        <li key={tile.id}>
          <button
            type="button"
            onClick={onOpen}
            aria-label={`Open ${tile.isVideo ? 'video' : 'photo'} ${index + 1} in the feed preview`}
            className="relative block size-16 overflow-hidden rounded-lg border border-line bg-canvas transition-transform duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:scale-95 motion-reduce:transition-none"
          >
            <Still src={tile.still} alt={tile.alt} sizes="64px" />
            {tile.isVideo ? (
              <span className="absolute inset-0 grid place-items-center bg-black/25 text-white">
                <Play aria-hidden className="size-5 fill-current" />
              </span>
            ) : null}
            {tile.isRemoved ? (
              <span className="bg-danger-solid/90 absolute inset-x-0 bottom-0 py-0.5 text-center text-[11px] font-medium text-white">
                Removed
              </span>
            ) : null}
            {index === shown.length - 1 && more > 0 ? (
              <span className="absolute inset-0 grid place-items-center bg-black/55 text-body-sm font-semibold text-white">
                +{more}
              </span>
            ) : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * A reel as candidates see it: it plays only the part they shared (start to end), then
 * stops at the end. Sound is off until the moderator turns it on in the controls.
 */
export function ReelPlayer({ video }: { video: FeedVideo }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const start = video.startMs / 1000;
  const end = video.endMs === null ? null : video.endMs / 1000;
  if (!video.url || failed) {
    return (
      <div className="relative aspect-[9/16] w-full max-w-[280px] overflow-hidden rounded-lg">
        <Unavailable label={video.url ? 'Couldn’t load the video' : 'No video file'} />
      </div>
    );
  }
  return (
    <video
      ref={ref}
      src={video.url}
      poster={video.posterUrl ?? undefined}
      controls
      muted
      playsInline
      preload="metadata"
      aria-label="The reel"
      onLoadedMetadata={(event) => {
        if (start > 0) event.currentTarget.currentTime = start;
      }}
      onTimeUpdate={(event) => {
        const element = event.currentTarget;
        if (end !== null && element.currentTime >= end) {
          element.pause();
          element.currentTime = start;
        } else if (element.currentTime < start - 0.25) {
          element.currentTime = start;
        }
      }}
      onError={() => setFailed(true)}
      className="aspect-[9/16] w-full max-w-[280px] rounded-lg bg-black object-contain"
    />
  );
}

/** Every photo and video in the post, full size, in order. */
export function MediaGallery({ media }: { media: readonly FeedMedia[] }) {
  if (media.length === 0) return null;
  return (
    <ul className="flex flex-col gap-3" aria-label="Photos and videos">
      {media.map((item, index) => (
        <li key={item.id} className="flex flex-col gap-1">
          {item.kind === 'video' ? (
            item.url ? (
              <video
                src={item.url}
                poster={item.posterUrl ?? undefined}
                controls
                muted
                playsInline
                preload="metadata"
                aria-label={item.alt ?? `Video ${index + 1}`}
                className="max-h-[420px] w-full rounded-lg bg-black object-contain"
              />
            ) : (
              <div className="relative aspect-video w-full overflow-hidden rounded-lg">
                <Unavailable label="No video file" />
              </div>
            )
          ) : (
            <div
              className={cn(
                'relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-canvas',
                item.isRemoved && 'opacity-60',
              )}
            >
              <Still
                src={item.url}
                alt={item.alt ?? `Photo ${index + 1}`}
                sizes="(min-width: 768px) 560px, 100vw"
                contain
              />
            </div>
          )}
          <p className="text-caption text-fg-secondary">
            {item.kind === 'video' ? 'Video' : 'Photo'} {index + 1} of {media.length}
            {item.isRemoved ? ' · Removed' : ''}
            {item.alt ? ` · “${item.alt}”` : ' · No description'}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** A 40px square for list rows: the photo (or a video's cover), or the image icon. */
export function MediaThumb({ src, isVideo = false }: { src: string | null; isVideo?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      aria-hidden
      className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-md border border-line bg-canvas text-icon"
    >
      {src && !failed ? (
        <Image
          src={src}
          alt=""
          fill
          sizes="40px"
          unoptimized
          draggable={false}
          onError={() => setFailed(true)}
          className="object-cover"
        />
      ) : (
        <ImageIcon className="size-[18px]" />
      )}
      {isVideo && src && !failed ? (
        <Play className="absolute size-4 fill-white text-white drop-shadow" />
      ) : null}
    </span>
  );
}

/** A story's photo or video as the owner's study partners see it, upright and full height. */
export function StoryMedia({
  kind,
  url,
  posterUrl,
}: {
  kind: 'photo' | 'video';
  url: string | null;
  posterUrl: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const frame = 'relative aspect-[9/16] w-full max-w-[280px] overflow-hidden rounded-lg bg-canvas';
  if (kind === 'photo') {
    return (
      <div className={frame}>
        <Still src={url} alt="The story photo" sizes="280px" contain />
      </div>
    );
  }
  if (!url || failed) {
    return (
      <div className={frame}>
        <Unavailable label={url ? 'Couldn’t load the video' : 'No video file'} />
      </div>
    );
  }
  return (
    <video
      src={url}
      poster={posterUrl ?? undefined}
      controls
      muted
      playsInline
      preload="metadata"
      aria-label="The story video"
      onError={() => setFailed(true)}
      className="aspect-[9/16] w-full max-w-[280px] rounded-lg bg-black object-contain"
    />
  );
}

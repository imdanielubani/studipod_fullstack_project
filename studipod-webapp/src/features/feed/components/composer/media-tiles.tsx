'use client';

import { useTranslations } from 'next-intl';
import { useState, type DragEvent, type KeyboardEvent, type Ref } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import type { DraftMedia } from './composer-model';
import { TILE_DRAG_TYPE } from './file-picker';
import { FinishingBar } from './finishing-bar';

/** A photo or a video's still, drawn from this device (next/image can't load object URLs). */
export function MediaThumb({
  item,
  className,
  onRatio,
}: {
  item: DraftMedia;
  className?: string;
  /** Reports the photo's own shape once it loads (for "Original"). */
  onRatio?: (ratio: number) => void;
}) {
  const src = item.kind === 'photo' ? item.src : item.poster;
  if (!src) {
    return (
      <span className={cn('grid size-full place-items-center bg-[#0b1220] text-white', className)}>
        <ShellIcon name="video" size={22} />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      draggable={false}
      onLoad={(event) => {
        const image = event.currentTarget;
        if (onRatio && image.naturalHeight > 0) onRatio(image.naturalWidth / image.naturalHeight);
      }}
      className={cn('size-full object-cover', className)}
    />
  );
}

/** "0:42" with a camera, bottom left of a video tile. */
export function DurationBadge({ duration, className }: { duration?: string; className?: string }) {
  return (
    <span
      className={cn(
        'absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-sm bg-black/70 px-1.5 py-0.5 text-caption font-medium text-white',
        className,
      )}
    >
      <ShellIcon name="video" size={12} />
      {duration ?? '0:00'}
    </span>
  );
}

const TILE = 'relative size-20 shrink-0 overflow-hidden rounded-lg md:size-[104px]';

type MediaTileProps = {
  item: DraftMedia;
  index: number;
  total: number;
  onOpen: () => void;
  onRemove?: () => void;
  onMove: (to: number) => void;
  onDragStartTile: () => void;
  onDropTile: () => void;
  onRatio: (ratio: number) => void;
};

/**
 * One photo or video in the post (design "Feed/Photo", 104px, radius 8; 80px on phones):
 * remove top right, the length on videos, a red outline when it's too big or didn't upload,
 * the upload progress over it while uploading. Select a photo to describe it; Alt and an
 * arrow key, or dragging, change the order.
 */
export function MediaTile({
  item,
  index,
  total,
  onOpen,
  onRemove,
  onMove,
  onDragStartTile,
  onDropTile,
  onRatio,
}: MediaTileProps) {
  const t = useTranslations('Feed.Composer.media');
  const [isDropTarget, setIsDropTarget] = useState(false);
  const number = index + 1;
  const isProblem = item.status === 'failed' || item.status === 'tooBig';

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!event.altKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      onMove(Math.max(0, index - 1));
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      onMove(Math.min(total - 1, index + 1));
    }
  };

  let label = t('describe', { index: number, hasAlt: String(!!item.alt), alt: item.alt });
  if (item.kind === 'video')
    label = t('videoTile', { index: number, duration: item.duration ?? '0:00' });
  if (item.status === 'failed') label = t('retry', { kind: item.kind, index: number });
  if (item.status === 'uploading') label = t('uploading', { kind: item.kind, index: number });
  if (item.status === 'uploading' && item.isFinishing)
    label = t('finishingTile', { kind: item.kind, index: number });
  if (item.status === 'uploading' && item.isPreparing && !item.isFinishing)
    label = t('preparingTile', { index: number });

  const onDragOver = (event: DragEvent) => {
    if (!Array.from(event.dataTransfer.types).includes(TILE_DRAG_TYPE)) return;
    event.preventDefault();
    setIsDropTarget(true);
  };

  return (
    <li
      className={cn(TILE, 'animate-pop', isDropTarget && 'ring-2 ring-focus ring-offset-2')}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(TILE_DRAG_TYPE, item.id);
        event.dataTransfer.effectAllowed = 'move';
        onDragStartTile();
      }}
      onDragOver={onDragOver}
      onDragLeave={() => setIsDropTarget(false)}
      onDrop={(event) => {
        if (!Array.from(event.dataTransfer.types).includes(TILE_DRAG_TYPE)) return;
        event.preventDefault();
        event.stopPropagation();
        setIsDropTarget(false);
        onDropTile();
      }}
    >
      <button
        type="button"
        aria-label={label}
        onClick={onOpen}
        onKeyDown={onKeyDown}
        disabled={item.status === 'uploading'}
        className="block size-full cursor-pointer focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-progress"
      >
        <MediaThumb item={item} onRatio={item.ratio ? undefined : onRatio} />
        {item.kind === 'video' ? <DurationBadge duration={item.duration} /> : null}
        {item.status === 'uploading' ? <UploadState item={item} /> : null}
        {item.status === 'failed' ? (
          <span className="absolute inset-0 grid place-items-center bg-black/55 text-white">
            <span className="flex flex-col items-center gap-1 text-caption font-medium">
              <ShellIcon name="refresh" size={18} />
              {t('retryShort')}
            </span>
          </span>
        ) : null}
      </button>
      {isProblem ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-lg border-2 border-danger"
        />
      ) : null}
      {onRemove ? (
        <button
          type="button"
          aria-label={t('remove', { kind: item.kind, index: number })}
          onClick={onRemove}
          className="absolute top-1 right-1 grid size-6 cursor-pointer place-items-center rounded-full bg-black/75 text-white transition-transform duration-150 ease-out hover:scale-105 focus-visible:shadow-focus focus-visible:outline-none active:scale-95"
        >
          <ShellIcon name="x" size={12} />
        </button>
      ) : null}
    </li>
  );
}

/** Preparing (made smaller on this device), uploading with its percentage, or finishing. */
function UploadState({ item }: { item: DraftMedia }) {
  const t = useTranslations('Feed.Composer.media');
  if (item.isFinishing) return <FinishingOverlay label={t('finishing')} />;
  if (item.isPreparing) {
    return <UploadOverlay key="preparing" progress={item.progress} label={t('preparing')} />;
  }
  return <UploadOverlay key="uploading" progress={item.progress} />;
}

/** Sent, and the server is checking and saving it: no percentage, a moving bar. */
function FinishingOverlay({ label }: { label: string }) {
  return (
    <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50 px-3 text-white">
      <span aria-live="polite" className="animate-enter text-body-sm font-semibold">
        {label}
      </span>
      <FinishingBar label={label} trackClassName="bg-white/30" fillClassName="bg-white" />
    </span>
  );
}

/** A percentage and a bar that fills; with `label`, the phase it is in ("Preparing…"). */
function UploadOverlay({ progress, label }: { progress: number; label?: string }) {
  return (
    <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50 px-3 text-white">
      {label ? (
        <span aria-live="polite" className="animate-enter text-body-sm font-semibold">
          {label}
        </span>
      ) : null}
      <span className="animate-enter text-body-sm font-semibold tabular-nums">{progress}%</span>
      <span
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="block h-1 w-full overflow-hidden rounded-full bg-white/30"
      >
        <span
          className="block h-full origin-left rounded-full bg-white transition-transform duration-100 ease-linear"
          style={{ transform: `scaleX(${progress / 100})` }}
        />
      </span>
    </span>
  );
}

/** The dashed "+ Add" tile; on phones only the plus. */
export function AddTile({
  onClick,
  label,
  word,
  buttonRef,
  isExpanded,
}: {
  onClick: () => void;
  label: string;
  word: string;
  buttonRef?: Ref<HTMLButtonElement>;
  isExpanded?: boolean;
}) {
  return (
    <li className={TILE}>
      <button
        ref={buttonRef}
        type="button"
        onClick={onClick}
        aria-haspopup="menu"
        aria-expanded={isExpanded}
        aria-label={label}
        className="flex size-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-strong text-link transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none aria-expanded:border-solid aria-expanded:border-line-brand"
      >
        <ShellIcon name="plus" size={20} />
        <span aria-hidden className="text-body-sm font-medium max-md:hidden">
          {word}
        </span>
      </button>
    </li>
  );
}

'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';

import { cn } from '@/lib/utilities/cn';

import type { FeedReel } from '../../lib/types';
import { isOtherButton, VIEWER_CONTENT } from '../backdrop-close';
import { ON_DARK_FOCUS, SoundButton } from './reel-controls';

/**
 * Phones and tablets with comments open: the reel shrinks into the space above the comments
 * sheet, a rounded 9:16 card in the middle with sound at the bottom right. Tapping the reel,
 * or the dark around it, closes the comments and brings it back to full size. When the keyboard opens the space
 * gets smaller and the reel shrinks with it.
 */
export function ReelCommentsPreview({
  reel,
  onClose,
  isClosing,
}: {
  reel: FeedReel;
  onClose: () => void;
  isClosing: boolean;
}) {
  const t = useTranslations('Feed.ReelComments');
  const previewRef = useRef<HTMLButtonElement>(null);
  return (
    <div
      {...VIEWER_CONTENT}
      // Anywhere above the sheet, the reel or the dark around it, closes the comments.
      onClick={(event) => {
        if (!isOtherButton(event.target, previewRef.current)) onClose();
      }}
      className={cn(
        'relative flex min-h-0 flex-1 justify-center px-4 pt-[max(12px,env(safe-area-inset-top))] pb-3 lg:hidden',
        // Closing, the reel stays put while the sheet slides away, then takes the screen back.
        !isClosing && 'animate-in ease-drawer animation-duration-280 fade-in-0 zoom-in-110',
      )}
    >
      {/* Measures the space so the reel keeps its 9:16 shape, however little room is left. */}
      <div className="[container-type:size] grid size-full place-items-center">
        <button
          ref={previewRef}
          type="button"
          aria-label={t('backToReel')}
          className={cn(
            'relative aspect-[9/16] w-[min(100cqw,calc(100cqh*9/16))] cursor-pointer overflow-hidden rounded-2xl bg-[#1e293b]',
            ON_DARK_FOCUS,
          )}
        >
          <Image src={reel.poster} alt="" fill sizes="320px" className="object-cover" />
        </button>
      </div>
      <SoundButton className="absolute right-4 bottom-3 size-10" />
    </div>
  );
}

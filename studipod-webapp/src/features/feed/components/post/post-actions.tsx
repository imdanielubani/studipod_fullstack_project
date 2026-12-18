'use client';

import type { IntentHandlers } from '@/features/app-shell/hooks/use-prefetch-on-intent';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

const ACTION =
  'inline-flex h-10 min-w-[60px] cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[13px] leading-[18px] font-medium text-fg transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none active:bg-subtle';

/** Viewer rail (design post viewer): 44px round buttons, 48px on desktop, the count under. */
const CIRCLED =
  'group h-auto min-w-0 flex-col gap-1 rounded-full p-0 text-[12px] leading-4 hover:bg-transparent active:bg-transparent';
const CIRCLE =
  'size-11 items-center justify-center rounded-full bg-white/12 transition-colors duration-150 ease-out group-hover:bg-white/20 lg:size-12 lg:bg-white/10';

type LikeButtonProps = {
  isLiked: boolean;
  count: number;
  onToggle: () => void;
  /** Light text and icon for reels, over the video. */
  isOnMedia?: boolean;
  /** Reels stack the icon over the count. */
  isStacked?: boolean;
  /** The post viewer puts the icon in a round button over the count. */
  isCircled?: boolean;
  className?: string;
};

/**
 * Like (design "Feed/Action"): an outline heart and its count; liked, a filled rose heart
 * and a rose count. Liking springs the heart 1 to 1.25 to 1 (300ms) and rolls the count up
 * 8px; unliking rolls it down. Under reduced motion both simply change.
 */
export function LikeButton({
  isLiked,
  count,
  onToggle,
  isOnMedia,
  isStacked,
  isCircled,
  className,
}: LikeButtonProps) {
  const t = useTranslations('Feed.PostCard');
  // Counts the presses so each one restarts the animations (a new key remounts them).
  const [presses, setPresses] = useState(0);
  const [direction, setDirection] = useState<'up' | 'down'>('up');

  return (
    <button
      type="button"
      aria-pressed={isLiked}
      aria-label={`${isLiked ? t('unlike') : t('like')}, ${t('likeCount', { count })}`}
      onClick={() => {
        setDirection(isLiked ? 'down' : 'up');
        setPresses((value) => value + 1);
        onToggle();
      }}
      className={cn(
        ACTION,
        isStacked && 'h-auto min-w-0 flex-col gap-1 px-1 py-1',
        isOnMedia && 'text-white hover:bg-white/10 active:bg-white/10',
        isCircled && CIRCLED,
        className,
      )}
    >
      <span
        key={`heart-${presses}`}
        className={cn(
          'inline-flex',
          isCircled && CIRCLE,
          presses > 0 && isLiked && 'animate-like-pop',
        )}
      >
        <ShellIcon
          name={isLiked ? 'heart-filled' : 'heart'}
          size={isCircled ? 24 : isStacked ? 28 : 22}
          className={isLiked ? 'text-[#e11d48]' : isOnMedia ? 'text-white' : 'text-icon-strong'}
        />
      </span>
      <span className="overflow-hidden" aria-hidden>
        <span
          key={`count-${presses}`}
          className={cn(
            'block tabular-nums',
            presses > 0 && (direction === 'up' ? 'animate-count-up' : 'animate-count-down'),
            isLiked && !isOnMedia && 'text-[#e11d48]',
          )}
        >
          {count}
        </span>
      </span>
    </button>
  );
}

type ActionButtonProps = {
  icon: ShellIconName;
  count?: number;
  label: string;
  onClick: () => void;
  isOnMedia?: boolean;
  isStacked?: boolean;
  isCircled?: boolean;
  isPressed?: boolean;
  className?: string;
  /** Starts loading what the button opens (a popup's list) on touch, hover or focus. */
  intent?: IntentHandlers;
};

/** Comment, Share and Save: an icon with its count, the same 40px target as Like. */
export function ActionButton({
  icon,
  count,
  label,
  onClick,
  isOnMedia,
  isStacked,
  isCircled,
  isPressed,
  className,
  intent,
}: ActionButtonProps) {
  return (
    <button
      {...intent}
      type="button"
      aria-label={label}
      aria-pressed={isPressed}
      onClick={onClick}
      className={cn(
        ACTION,
        isStacked && 'h-auto min-w-0 flex-col gap-1 px-1 py-1',
        isOnMedia && 'text-white hover:bg-white/10 active:bg-white/10',
        isCircled && CIRCLED,
        className,
      )}
    >
      <span className={cn('inline-flex', isCircled && CIRCLE)}>
        <ShellIcon
          name={icon}
          size={isCircled ? 24 : isStacked ? 28 : 22}
          className={isOnMedia ? 'text-white' : 'text-icon-strong'}
        />
      </span>
      {count === undefined ? null : (
        <span aria-hidden className="tabular-nums">
          {count}
        </span>
      )}
    </button>
  );
}

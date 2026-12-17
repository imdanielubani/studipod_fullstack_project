'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

const ACTION =
  'inline-flex h-10 min-w-[60px] cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[13px] leading-[18px] font-medium text-fg transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none active:bg-subtle';

type LikeButtonProps = {
  isLiked: boolean;
  count: number;
  onToggle: () => void;
  /** Light text and icon for reels, over the video. */
  isOnMedia?: boolean;
  /** Reels stack the icon over the count. */
  isStacked?: boolean;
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
        className,
      )}
    >
      <span
        key={`heart-${presses}`}
        className={cn('inline-flex', presses > 0 && isLiked && 'animate-like-pop')}
      >
        <ShellIcon
          name={isLiked ? 'heart-filled' : 'heart'}
          size={isStacked ? 28 : 22}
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
  isPressed?: boolean;
  className?: string;
};

/** Comment, Share and Save: an icon with its count, the same 40px target as Like. */
export function ActionButton({
  icon,
  count,
  label,
  onClick,
  isOnMedia,
  isStacked,
  isPressed,
  className,
}: ActionButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isPressed}
      onClick={onClick}
      className={cn(
        ACTION,
        isStacked && 'h-auto min-w-0 flex-col gap-1 px-1 py-1',
        isOnMedia && 'text-white hover:bg-white/10 active:bg-white/10',
        className,
      )}
    >
      <ShellIcon
        name={icon}
        size={isStacked ? 28 : 22}
        className={isOnMedia ? 'text-white' : 'text-icon-strong'}
      />
      {count === undefined ? null : (
        <span aria-hidden className="tabular-nums">
          {count}
        </span>
      )}
    </button>
  );
}

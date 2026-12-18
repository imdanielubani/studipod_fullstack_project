'use client';

import type { IntentHandlers } from '@/features/app-shell/hooks/use-prefetch-on-intent';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { useFeedStore } from '../../lib/feed-store';
import type { FeedPerson } from '../../lib/types';

/** Focus ring that reads on the dark reels background. */
export const ON_DARK_FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black/60';

/** Round 32px control over the video (design "Feed/Sound button" and "Play pause", Overlay). */
export const OVERLAY_CONTROL = cn(
  'grid size-8 cursor-pointer place-items-center rounded-full bg-black/60 text-white transition-[background-color,transform] duration-150 ease-out hover:bg-black/75 active:scale-95',
  ON_DARK_FOCUS,
);

/** Plain 24px control in a reel's header (design "Plain" style: no circle). */
export const PLAIN_CONTROL = cn(
  'grid size-8 cursor-pointer place-items-center rounded-full text-white transition-[background-color,transform] duration-150 ease-out hover:bg-white/10 active:scale-95',
  ON_DARK_FOCUS,
);

/** Pause glyph: two rounded bars. */
export function PauseGlyph({ isLarge }: { isLarge?: boolean }) {
  return (
    <span aria-hidden className={cn('relative block', isLarge ? 'size-5' : 'size-4')}>
      <span
        className={cn(
          'absolute rounded-[1.5px] bg-white',
          isLarge ? 'top-0.5 left-0.5 h-4 w-1.5' : 'top-[1.5px] left-[2px] h-[13px] w-1',
        )}
      />
      <span
        className={cn(
          'absolute rounded-[1.5px] bg-white',
          isLarge ? 'top-0.5 right-0.5 h-4 w-1.5' : 'top-[1.5px] left-[9px] h-[13px] w-1',
        )}
      />
    </span>
  );
}

/** Play glyph: a white triangle, nudged right so it looks centred. */
export function PlayGlyph({ size = 'sm' }: { size?: 'sm' | 'md' | 'lg' }) {
  const shape = {
    sm: 'ml-0.5 border-y-[7px] border-l-[11px]',
    md: 'ml-0.5 border-y-[8px] border-l-[13px]',
    lg: 'ml-1.5 border-y-[13px] border-l-[22px]',
  }[size];
  return (
    <span aria-hidden className={cn('block size-0 border-y-transparent border-l-white', shape)} />
  );
}

/** Sound on or off for every reel and feed video (one shared choice). */
export function SoundButton({ isPlain, className }: { isPlain?: boolean; className?: string }) {
  const t = useTranslations('Feed.Reels');
  const isMuted = useFeedStore((state) => state.isMuted);
  const setMuted = useFeedStore((state) => state.setMuted);
  return (
    <button
      type="button"
      aria-label={isMuted ? t('unmute') : t('mute')}
      aria-pressed={!isMuted}
      onClick={(event) => {
        event.stopPropagation();
        setMuted(!isMuted);
      }}
      className={cn(isPlain ? PLAIN_CONTROL : OVERLAY_CONTROL, className)}
    >
      <ShellIcon name={isMuted ? 'volume-off' : 'volume'} size={isPlain ? 20 : 16} />
    </button>
  );
}

const RAIL_CIRCLE =
  'grid size-11 place-items-center rounded-full bg-white/12 transition-[background-color,transform] duration-150 ease-out group-hover/rail:bg-white/20 group-active/rail:scale-95 md:bg-white/10 lg:size-12';
const RAIL_BUTTON = cn(
  'group/rail flex cursor-pointer flex-col items-center gap-1 rounded-full text-caption font-medium text-white',
  ON_DARK_FOCUS,
);

type RailButtonProps = {
  icon: ShellIconName;
  label: string;
  count?: number;
  isPressed?: boolean;
  hasPopup?: 'dialog' | 'menu';
  onClick: () => void;
  /** Starts loading what the button opens on touch, hover or focus. */
  intent?: IntentHandlers;
};

/** Comment, Send, Save and ⋯ beside a reel: a 48px (phones 44px) circle, count underneath. */
export function RailButton({
  icon,
  label,
  count,
  isPressed,
  hasPopup,
  onClick,
  intent,
}: RailButtonProps) {
  return (
    <button
      {...intent}
      type="button"
      aria-label={label}
      aria-pressed={isPressed}
      aria-haspopup={hasPopup}
      onClick={onClick}
      className={RAIL_BUTTON}
    >
      <span className={RAIL_CIRCLE}>
        <ShellIcon name={icon} size={24} className="text-white" />
      </span>
      {count === undefined ? null : (
        <span aria-hidden className="tabular-nums [text-shadow:0_1px_2px_rgb(0_0_0/0.4)]">
          {count}
        </span>
      )}
    </button>
  );
}

type RailLikeProps = { isLiked: boolean; count: number; onToggle: () => void };

/**
 * Like (design "Reel/Like"): the heart turns rose and springs 1 to 1.25 to 1 (300ms) while
 * the count rolls up 8px; unliking rolls it down.
 */
export function RailLike({ isLiked, count, onToggle }: RailLikeProps) {
  const t = useTranslations('Feed.Reels');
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
      className={RAIL_BUTTON}
    >
      <span className={RAIL_CIRCLE}>
        <span
          key={`heart-${presses}`}
          className={cn('inline-flex', presses > 0 && isLiked && 'animate-like-pop')}
        >
          <ShellIcon
            name={isLiked ? 'heart-filled' : 'heart'}
            size={24}
            className={isLiked ? 'text-[#f43f5e]' : 'text-white'}
          />
        </span>
      </span>
      <span aria-hidden className="overflow-hidden">
        <span
          key={`count-${presses}`}
          className={cn(
            'block tabular-nums [text-shadow:0_1px_2px_rgb(0_0_0/0.4)]',
            presses > 0 && (direction === 'up' ? 'animate-count-up' : 'animate-count-down'),
          )}
        >
          {count}
        </span>
      </span>
    </button>
  );
}

/** "Follow" on a reel (design "Feed/Follow button"): blue, then a quiet "Requested". */
export function ReelFollowButton({
  person,
  className,
}: {
  person: FeedPerson;
  className?: string;
}) {
  const t = useTranslations('Feed.Reels');
  const isRequested = useFeedStore((state) => !!state.requested[person.id]);
  const requestPartner = useFeedStore((state) => state.requestPartner);
  const cancelRequest = useFeedStore((state) => state.cancelRequest);
  if (person.relationship !== 'none') return null;
  return (
    <button
      type="button"
      aria-pressed={isRequested}
      aria-label={
        isRequested
          ? t('cancelRequest', { name: person.name })
          : t('followName', { name: person.name })
      }
      onClick={(event) => {
        event.stopPropagation();
        if (isRequested) cancelRequest(person.id);
        else requestPartner(person.id);
      }}
      className={cn(
        'h-8 shrink-0 cursor-pointer rounded-lg px-4 text-body-sm font-medium text-white transition-[background-color,transform] duration-150 ease-out active:scale-[0.97] md:h-[30px] md:px-5',
        isRequested ? 'bg-white/20 hover:bg-white/25' : 'bg-[#2563eb] hover:bg-[#1d4ed8]',
        ON_DARK_FOCUS,
        className,
      )}
    >
      <span key={String(isRequested)} className="inline-block animate-fade-in">
        {isRequested ? t('requested') : t('follow')}
      </span>
    </button>
  );
}

/** A dark round button for the reels screen (close, back, up and down). */
export function ScreenButton({
  label,
  onClick,
  children,
  isDisabled,
  className,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  isDisabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={isDisabled}
      onClick={onClick}
      className={cn(
        'grid cursor-pointer place-items-center rounded-full text-white transition-[background-color,transform,opacity] duration-150 ease-out hover:bg-white/10 active:scale-95 disabled:pointer-events-none disabled:opacity-40',
        ON_DARK_FOCUS,
        className,
      )}
    >
      {children}
    </button>
  );
}

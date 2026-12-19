'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { agoText } from '../../api/adapt';
import type { ApiStory } from '../../api/stories';
import type { FeedPerson } from '../../lib/types';
import { FeedAvatar } from '../feed-avatar';
import { ON_DARK_FOCUS, PauseGlyph, PlayGlyph, PLAIN_CONTROL } from '../reels/reel-controls';
import { StoryReplyBar } from './story-reply-bar';
import { storyTimeLeft } from './story-steps';

const PILL = cn(
  'inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-white/15 px-4 text-body-sm font-medium text-white transition-[background-color,transform] duration-150 ease-out hover:bg-white/25 active:scale-[0.97] disabled:opacity-60',
  ON_DARK_FOCUS,
);

/** One bar per story: full for those before, filling for this one, empty for the rest. */
function ProgressBars({
  count,
  index,
  progress,
}: {
  count: number;
  index: number;
  progress: number;
}) {
  return (
    <div aria-hidden className="flex gap-1">
      {Array.from({ length: count }, (_, bar) => (
        <span key={bar} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
          <span
            className="block h-full origin-left rounded-full bg-white transition-transform duration-100 ease-linear"
            style={{
              transform: `scaleX(${bar < index ? 1 : bar === index ? progress : 0})`,
            }}
          />
        </span>
      ))}
    </div>
  );
}

function useTimeLeft(expiresAt: string): string {
  const t = useTranslations('Feed.Stories.viewer');
  const [now] = useState(() => Date.now());
  const left = storyTimeLeft(expiresAt, now);
  return left.unit === 'hours'
    ? t('leftHours', { count: left.count })
    : t('leftMinutes', { count: left.count });
}

type StoryHeaderProps = {
  person: FeedPerson | undefined;
  isMine: boolean;
  story: ApiStory;
  count: number;
  index: number;
  progress: number;
  isPaused: boolean;
  isVideo: boolean;
  isMuted: boolean;
  onTogglePause: () => void;
  onToggleSound: () => void;
  onClose: () => void;
};

/** The bars, who shared it and when, and pause, sound and (on phones) close. */
export function StoryHeader({
  person,
  isMine,
  story,
  count,
  index,
  progress,
  isPaused,
  isVideo,
  isMuted,
  onTogglePause,
  onToggleSound,
  onClose,
}: StoryHeaderProps) {
  const t = useTranslations('Feed.Stories.viewer');
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-3 bg-linear-to-b from-black/55 to-black/0 px-3 pt-[max(12px,env(safe-area-inset-top))] pb-8">
      <ProgressBars count={count} index={index} progress={progress} />
      <div className="flex items-center gap-2.5">
        {person ? <FeedAvatar person={person} size={32} /> : null}
        <p className="min-w-0 flex-1 truncate text-body-sm text-white">
          <span className="font-semibold">{isMine ? t('yours') : person?.name}</span>
          <span className="ml-2 text-white/75">{agoText(story.postedAt)}</span>
        </p>
        <button
          type="button"
          onClick={onTogglePause}
          aria-label={isPaused ? t('play') : t('pause')}
          aria-pressed={isPaused}
          className={cn(PLAIN_CONTROL, 'pointer-events-auto size-10')}
        >
          {isPaused ? <PlayGlyph /> : <PauseGlyph />}
        </button>
        {isVideo ? (
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={isMuted ? t('soundOn') : t('soundOff')}
            aria-pressed={!isMuted}
            className={cn(PLAIN_CONTROL, 'pointer-events-auto size-10')}
          >
            <ShellIcon name={isMuted ? 'volume-off' : 'volume'} size={20} />
          </button>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className={cn(PLAIN_CONTROL, 'pointer-events-auto size-10 md:hidden')}
        >
          <ShellIcon name="x" size={22} />
        </button>
      </div>
    </div>
  );
}

type StoryFooterProps = {
  person: FeedPerson | undefined;
  isMine: boolean;
  story: ApiStory;
  onViewers: () => void;
  onDelete: () => void;
  onReport: () => void;
  /** A partner's: writing a reply holds the story still. */
  onReplyActive: (isActive: boolean) => void;
};

/**
 * Yours: who saw it, the time left and Delete. A partner's: quick reactions, a reply field
 * that sends them a message, and Report.
 */
export function StoryFooter({
  person,
  isMine,
  story,
  onViewers,
  onDelete,
  onReport,
  onReplyActive,
}: StoryFooterProps) {
  const t = useTranslations('Feed.Stories.viewer');
  const timeLeft = useTimeLeft(story.expiresAt);
  const reportButton = (
    <button
      type="button"
      onClick={onReport}
      aria-haspopup="dialog"
      aria-label={t('report')}
      className={cn(PLAIN_CONTROL, 'pointer-events-auto size-10 shrink-0')}
    >
      <ShellIcon name="flag" size={20} />
    </button>
  );
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-2 bg-linear-to-t from-black/60 to-black/0 px-3 pt-10 pb-[max(16px,env(safe-area-inset-bottom))]">
      {isMine ? (
        <>
          <button
            type="button"
            onClick={onViewers}
            aria-haspopup="dialog"
            className={cn(PILL, 'pointer-events-auto')}
          >
            <ShellIcon name="users" size={18} />
            {t('seenBy', { count: story.viewerCount ?? 0 })}
          </button>
          <span className="ml-auto text-caption text-white/80">{timeLeft}</span>
          <button
            type="button"
            onClick={onDelete}
            aria-haspopup="dialog"
            aria-label={t('delete')}
            className={cn(PLAIN_CONTROL, 'pointer-events-auto size-10')}
          >
            <ShellIcon name="trash" size={20} />
          </button>
        </>
      ) : person ? (
        <StoryReplyBar
          key={story.id}
          person={person}
          story={story}
          onActiveChange={onReplyActive}
          trailing={reportButton}
        />
      ) : (
        <span className="ml-auto">{reportButton}</span>
      )}
    </div>
  );
}

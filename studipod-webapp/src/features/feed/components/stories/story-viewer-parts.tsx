'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { useLiveMessages } from '@/features/messaging/hooks/use-live-messages';
import { cn } from '@/lib/utilities/cn';

import { isFeedLive } from '../../api';
import { agoText } from '../../api/adapt';
import type { ApiStory } from '../../api/stories';
import { useStoryUi } from '../../lib/story-ui-store';
import type { FeedPerson } from '../../lib/types';
import { FeedAvatar } from '../feed-avatar';
import { messageHref } from '../profile/profile-data';
import { ON_DARK_FOCUS, PauseGlyph, PlayGlyph, PLAIN_CONTROL } from '../reels/reel-controls';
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

/** With the API: opens your chat with them, starting one if there is none. */
function LiveReplyButton({ person }: { person: FeedPerson }) {
  const t = useTranslations('Feed.Stories.viewer');
  const tm = useTranslations('Messages');
  const messages = useLiveMessages();
  const router = useRouter();
  const close = useStoryUi((state) => state.close);
  const [isOpening, setIsOpening] = useState(false);
  const open = async () => {
    setIsOpening(true);
    try {
      const conversationId = await messages.start(person.id);
      close();
      router.push(`${SHELL_ROUTES.messages}/${conversationId}` as Route);
    } catch {
      setIsOpening(false);
      notify.error({
        id: 'story-message',
        title: tm('toasts.startFailedTitle'),
        description: tm('toasts.startFailedBody'),
        dismissLabel: tm('toastDismiss'),
      });
    }
  };
  return (
    <button
      type="button"
      onClick={() => void open()}
      disabled={isOpening}
      aria-busy={isOpening}
      className={PILL}
    >
      <ShellIcon name="message" size={18} />
      {t('reply', { name: person.name })}
    </button>
  );
}

function ReplyLink({ person }: { person: FeedPerson }) {
  const t = useTranslations('Feed.Stories.viewer');
  const close = useStoryUi((state) => state.close);
  return (
    <Link href={messageHref(person.id)} onClick={close} className={PILL}>
      <ShellIcon name="message" size={18} />
      {t('reply', { name: person.name })}
    </Link>
  );
}

type StoryFooterProps = {
  person: FeedPerson | undefined;
  isMine: boolean;
  story: ApiStory;
  onViewers: () => void;
  onDelete: () => void;
  onReport: () => void;
};

/** Yours: who saw it, the time left and Delete. A partner's: Message them and Report. */
export function StoryFooter({
  person,
  isMine,
  story,
  onViewers,
  onDelete,
  onReport,
}: StoryFooterProps) {
  const t = useTranslations('Feed.Stories.viewer');
  const timeLeft = useTimeLeft(story.expiresAt);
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
      ) : (
        <>
          {person ? (
            <span className="pointer-events-auto min-w-0">
              {isFeedLive() ? <LiveReplyButton person={person} /> : <ReplyLink person={person} />}
            </span>
          ) : null}
          <button
            type="button"
            onClick={onReport}
            aria-haspopup="dialog"
            aria-label={t('report')}
            className={cn(PLAIN_CONTROL, 'pointer-events-auto ml-auto size-10')}
          >
            <ShellIcon name="flag" size={20} />
          </button>
        </>
      )}
    </div>
  );
}

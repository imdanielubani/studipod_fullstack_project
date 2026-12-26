'use client';

import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type FormEvent } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { usePinAboveKeyboard, type VisibleArea } from '@/hooks/use-visual-viewport';
import { cn } from '@/lib/utilities/cn';

import { likeState, useFeedStore } from '../../lib/feed-store';
import { profileHref } from '../../lib/feed-routes';
import { useFeedUi } from '../../lib/feed-ui-store';
import { ME_ID } from '../../lib/feed-people';
import type { FeedReel } from '../../lib/types';
import { VIEWER_CONTENT } from '../backdrop-close';
import { ExpandableCaption } from '../expandable-caption';
import { FeedAvatar } from '../feed-avatar';
import { ON_DARK_FOCUS, PauseGlyph, PlayGlyph, PLAIN_CONTROL, SoundButton } from './reel-controls';
import { durationMs, type PartnerReelGroup } from './reel-data';
import { useReelProgress } from './reel-hooks';
import { ReelMedia, useReelVideo } from './reel-video';

type PartnerReelCardProps = {
  group: PartnerReelGroup;
  reelIndex: number;
  isPaused: boolean;
  /** A popup over the reel (options, Send) holds it still. */
  isHeld: boolean;
  /**
   * Writing a reply: the reel stays on screen and doesn't move on, but its video keeps playing
   * (from the start again at its end) behind the keyboard. A still holds.
   */
  isReplying?: boolean;
  onTogglePause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onClose: () => void;
  onOptions: (reel: FeedReel) => void;
  onReplyFocusChange: (isFocused: boolean) => void;
  /** The video started playing (it counts as watched). */
  onStarted?: () => void;
  /** What the on-screen keyboard leaves visible while a reply is typed (phones and tablets). */
  keyboardArea: VisibleArea | null;
  /** The next partner's name for the phone hint, while it shows. */
  hintName: string | null;
  className?: string;
};

const SHADOW = '[text-shadow:0_1px_2px_rgb(0_0_0/0.45)]';

/**
 * The reel playing in Partner reels (design "Partner reels"): one bar per reel at the
 * top (watched ones full, this one filling, the rest empty), the partner's name and time,
 * sound, pause and ⋯, the caption, and "Reply to Chidi Okafor" with Like and Send. Phones:
 * full screen with a close X, tap the left side for the previous reel and the right for the
 * next. Wider screens: a 9:16 card; tapping it pauses.
 */
export function PartnerReelCard({
  group,
  reelIndex,
  isPaused,
  isHeld,
  isReplying = false,
  onTogglePause,
  onPrevious,
  onNext,
  onClose,
  onOptions,
  onReplyFocusChange,
  onStarted,
  keyboardArea,
  hintName,
  className,
}: PartnerReelCardProps) {
  const t = useTranslations('Feed.PartnerReels');
  const tReels = useTranslations('Feed.Reels');
  const reel = group.reels[reelIndex] ?? group.reels[0];
  const { person } = group;
  const isOwn = person.id === ME_ID;
  const barRef = useRef<HTMLSpanElement>(null);
  // A real video moves on when its part ends; a still moves on by the clock.
  const video = useReelVideo(reel ?? EMPTY);
  const playback = {
    isActive: true,
    isPlaying: !isPaused && !isHeld,
    isLooping: isReplying,
    barRef,
    onEnd: onNext,
    onStarted,
  };
  useReelProgress(barRef, {
    durationMs: reel ? durationMs(reel.duration) : 0,
    isActive: !video.usesVideo,
    isPlaying: !isPaused && !isHeld && !isReplying,
    onEnd: onNext,
  });
  if (!reel) return null;
  const name = isOwn ? t('yourReel') : person.name;

  return (
    <article
      {...VIEWER_CONTENT}
      aria-label={t('progress', {
        index: reelIndex + 1,
        total: group.reels.length,
        name: person.name,
      })}
      className={cn('relative overflow-hidden bg-[#1e293b] md:rounded-2xl', className)}
    >
      <ReelMedia
        key={reel.id}
        reel={reel}
        video={video}
        playback={playback}
        priority
        sizes="(min-width: 768px) 560px, 100vw"
        posterClassName="animate-fade-in"
      />
      <button
        type="button"
        aria-label={isPaused ? tReels('play') : tReels('pause')}
        aria-pressed={isPaused}
        onClick={onTogglePause}
        className="absolute inset-0 hidden cursor-pointer focus-visible:shadow-[inset_0_0_0_3px_rgb(255_255_255/0.7)] focus-visible:outline-none md:block"
      />
      <div className="absolute inset-x-0 top-20 bottom-36 flex md:hidden">
        <button
          type="button"
          aria-label={t('previous')}
          onClick={onPrevious}
          className="w-1/3 focus:outline-none"
        />
        <button
          type="button"
          aria-label={t('next')}
          onClick={onNext}
          className="flex-1 focus:outline-none"
        />
      </div>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/50 to-transparent"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/70 to-transparent"
      />

      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-2 top-2 flex gap-1 md:inset-x-3 md:top-3"
      >
        {group.reels.map((entry, position) => (
          <span key={entry.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
            <span
              ref={position === reelIndex ? barRef : undefined}
              className={cn(
                'block h-full origin-left rounded-full bg-white',
                position < reelIndex ? 'scale-x-100' : 'scale-x-0',
              )}
            />
          </span>
        ))}
      </div>

      <div className="absolute inset-x-3 top-5 flex items-center gap-2.5 md:top-[26px]">
        <PrefetchLink
          href={profileHref(person.id)}
          aria-label={tReels('openProfile', { name: person.name })}
          className={cn('shrink-0 rounded-full', ON_DARK_FOCUS)}
        >
          <FeedAvatar person={person} size={32} className="ring-2 ring-white md:size-9" />
        </PrefetchLink>
        <p className={cn('flex min-w-0 items-baseline gap-1.5', SHADOW)}>
          <PrefetchLink
            href={profileHref(person.id)}
            className={cn(
              'truncate rounded-sm text-body-sm font-medium hover:underline',
              ON_DARK_FOCUS,
            )}
          >
            {name}
          </PrefetchLink>
          <span className="shrink-0 text-caption text-white/75">{reel.ago}</span>
        </p>
        <div className="ml-auto flex items-center gap-1">
          <SoundButton isPlain />
          <button
            type="button"
            aria-label={isPaused ? tReels('play') : tReels('pause')}
            aria-pressed={isPaused}
            onClick={onTogglePause}
            className={PLAIN_CONTROL}
          >
            {isPaused ? <PlayGlyph size="md" /> : <PauseGlyph isLarge />}
          </button>
          <button
            type="button"
            aria-label={tReels('options', { name: person.name })}
            aria-haspopup="dialog"
            onClick={() => onOptions(reel)}
            className={PLAIN_CONTROL}
          >
            <ShellIcon name="more" size={20} />
          </button>
          <button
            type="button"
            aria-label={t('close')}
            onClick={onClose}
            className={cn(PLAIN_CONTROL, 'md:hidden')}
          >
            <ShellIcon name="x" size={20} />
          </button>
        </div>
      </div>

      {isPaused ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 grid animate-fade-in place-items-center bg-black/30"
        >
          <span className="grid size-16 animate-pop place-items-center rounded-full bg-black/60">
            <PlayGlyph size="lg" />
          </span>
        </span>
      ) : null}

      {hintName ? (
        <span className="pointer-events-none absolute top-[64%] left-1/2 inline-flex -translate-x-1/2 animate-fade-in items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-caption whitespace-nowrap text-white md:hidden">
          {t('swipeHint', { name: hintName })}
          <ShellIcon name="chev-right" size={14} />
        </span>
      ) : null}

      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 px-4 pb-[max(16px,env(safe-area-inset-bottom))] md:px-3 md:pb-3">
        <ExpandableCaption
          text={reel.caption}
          lines={2}
          maxChars={60}
          isOnDark
          className={cn('text-body-sm md:text-[13px] md:leading-[18px]', SHADOW)}
        />
        {isOwn ? null : (
          <ReplyRow
            reel={reel}
            name={person.name}
            keyboardArea={keyboardArea}
            onFocusChange={onReplyFocusChange}
          />
        )}
      </div>
    </article>
  );
}

/** "Reply to Chidi Okafor" with Like and Send. A reply goes to them in Messages. */
function ReplyRow({
  reel,
  name,
  keyboardArea,
  onFocusChange,
}: {
  reel: FeedReel;
  name: string;
  keyboardArea: VisibleArea | null;
  onFocusChange: (isFocused: boolean) => void;
}) {
  // The bar spans the screen on phones (the row sits 16px in) and the card on wider screens.
  const isWide = useMediaQuery(TABLET_UP);
  const {
    spacerRef,
    spacerStyle,
    style: pinStyle,
  } = usePinAboveKeyboard(keyboardArea, isWide ? 12 : 16);
  const t = useTranslations('Feed.PartnerReels');
  const tReels = useTranslations('Feed.Reels');
  const id = useId();
  const [text, setText] = useState('');
  const [presses, setPresses] = useState(0);
  const likes = useFeedStore((state) => state.likes);
  const toggleLike = useFeedStore((state) => state.toggleLike);
  const open = useFeedUi((state) => state.open);
  const { isLiked } = likeState(likes, reel.id, reel.likeCount, reel.isLikedByYou ?? false);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    setText('');
    notify.success({
      title: t('replySent'),
      description: t('replySentBody', { name }),
      dismissLabel: tReels('dismiss'),
    });
  };

  return (
    <div ref={spacerRef} style={spacerStyle}>
      <form onSubmit={onSubmit} style={pinStyle} className="flex items-center gap-2">
        <label htmlFor={id} className="sr-only">
          {t('replyTo', { name })}
        </label>
        <input
          id={id}
          value={text}
          maxLength={1000}
          onChange={(event) => setText(event.target.value)}
          onFocus={() => onFocusChange(true)}
          onBlur={() => onFocusChange(false)}
          placeholder={t('replyTo', { name })}
          autoComplete="off"
          enterKeyHint="send"
          className="h-11 min-w-0 flex-1 rounded-full border border-white/60 bg-black/10 px-4 text-body-sm text-white placeholder:text-white/85 focus:border-white focus:outline-none md:h-10 md:text-[13px]"
        />
        {text.trim() ? (
          <button
            type="submit"
            className={cn(
              'h-10 animate-fade-in rounded-full px-2 text-body-sm font-medium text-white',
              ON_DARK_FOCUS,
            )}
          >
            {t('sendReply')}
          </button>
        ) : (
          <>
            <button
              type="button"
              aria-pressed={isLiked}
              aria-label={isLiked ? tReels('unlike') : tReels('like')}
              onClick={() => {
                setPresses((value) => value + 1);
                toggleLike(reel.id, isLiked);
              }}
              className={PLAIN_CONTROL}
            >
              <span
                key={presses}
                className={cn('inline-flex', presses > 0 && isLiked && 'animate-like-pop')}
              >
                <ShellIcon
                  name={isLiked ? 'heart-filled' : 'heart'}
                  size={22}
                  className={isLiked ? 'text-[#f43f5e]' : 'text-white'}
                />
              </span>
            </button>
            <button
              type="button"
              aria-label={t('share')}
              aria-haspopup="dialog"
              onClick={() => open({ kind: 'share', target: { type: 'reel', id: reel.id } })}
              className={PLAIN_CONTROL}
            >
              <ShellIcon name="send" size={22} />
            </button>
          </>
        )}
      </form>
    </div>
  );
}

/** Stands in while a group has no reel at this position, so the hooks run the same way. */
const EMPTY: FeedReel = {
  id: '',
  authorId: '',
  poster: '',
  alt: '',
  caption: '',
  duration: '0:00',
  likeCount: 0,
  commentCount: 0,
  shareCount: 0,
  comments: [],
  ago: '',
  isNew: false,
};

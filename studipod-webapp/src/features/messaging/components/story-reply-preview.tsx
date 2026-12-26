'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/components/ui/icon';
import { PlayGlyph } from '@/features/feed/components/reels/reel-controls';
import { ME_ID } from '@/features/feed/lib/feed-people';
import { useStoryUi } from '@/features/feed/lib/story-ui-store';
import { cn } from '@/lib/utilities/cn';

import type { StoryReplyView } from '../api/contract';

/** A reply of only emoji (up to three), shown large like a reaction. */
const EMOJI_ONLY =
  /^(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*){1,3}$/u;

export function isEmojiOnly(text: string): boolean {
  const trimmed = text.replace(/\s+/g, '');
  return trimmed.length > 0 && EMOJI_ONLY.test(trimmed);
}

type StoryReplyPreviewProps = {
  story: StoryReplyView;
  /** You replied (their story); otherwise they replied to yours. */
  isMine: boolean;
};

/**
 * Above a reply to a story, like Instagram: "You replied to their story" or "Replied to your
 * story" with a small picture of it. Tapping it opens the story while it is still live; once it
 * ran out or was removed, "Story unavailable" shows in its place.
 */
export function StoryReplyPreview({ story, isMine }: StoryReplyPreviewProps) {
  const t = useTranslations('Messages.storyReply');
  const openViewer = useStoryUi((state) => state.openViewer);
  // Your own story opens as yours; theirs by their id.
  const personId = isMine ? story.ownerId : ME_ID;
  const canOpen = story.isAvailable && personId !== null;
  return (
    <div className={cn('flex flex-col gap-1', isMine ? 'items-end' : 'items-start')}>
      <p className="text-caption text-fg-secondary">{isMine ? t('mine') : t('theirs')}</p>
      {canOpen ? (
        <button
          type="button"
          onClick={() => openViewer([personId], personId, story.id)}
          aria-label={isMine ? t('openLabel') : t('openYoursLabel')}
          className="relative block aspect-[9/16] w-[96px] cursor-pointer overflow-hidden rounded-xl border border-line bg-subtle transition-transform duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.97] motion-safe:animate-pop"
        >
          {story.imageUrl ? (
            <Image
              src={story.imageUrl}
              alt=""
              fill
              sizes="96px"
              // Signed, short-lived links from private storage: the optimiser can't fetch them.
              unoptimized
              className="object-cover"
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-fg-tertiary">
              <ShellIcon name="image" size={22} />
            </span>
          )}
          {story.kind === 'video' ? (
            <span className="absolute inset-0 grid place-items-center">
              <span className="grid size-8 place-items-center rounded-full bg-black/55 text-white">
                <PlayGlyph />
              </span>
            </span>
          ) : null}
        </button>
      ) : (
        <p className="grid aspect-[9/16] w-[96px] place-items-center rounded-xl border border-dashed border-line bg-subtle px-2 text-center text-caption text-fg-tertiary italic">
          {t('unavailable')}
        </p>
      )}
    </div>
  );
}

/** An emoji-only reply: large, without a bubble. */
export function BigEmoji({ text }: { text: string }) {
  return (
    <p className="text-[44px] leading-none motion-safe:animate-pop" role="img" aria-label={text}>
      {text.trim()}
    </p>
  );
}

'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import { useFeedUi } from '../../lib/feed-ui-store';
import { feedPerson, ME_ID } from '../../lib/sample-feed';
import { FeedAvatar } from '../feed-avatar';
import { useFeedExamName } from './posting-notices';

type ComposerRowProps = {
  /** Posting is closed for now (email not verified, offline): the row dims and explains why. */
  onBlocked: (() => void) | null;
};

/**
 * Top of the feed (design "Feed/Composer"): your avatar and "Share a photo or video with Final
 * FRCA candidates" (shorter on phones). Tapping it opens New post.
 */
export function ComposerRow({ onBlocked }: ComposerRowProps) {
  const t = useTranslations('Feed.Home.composer');
  const open = useFeedUi((state) => state.open);
  const me = feedPerson(ME_ID);
  const exam = useFeedExamName();
  const isBlocked = onBlocked !== null;

  return (
    <div className="border-y border-line bg-surface px-4 py-3 md:rounded-2xl md:border md:p-4">
      <button
        type="button"
        aria-label={t('label', { exam })}
        aria-haspopup="dialog"
        aria-disabled={isBlocked || undefined}
        onClick={() => (onBlocked ? onBlocked() : open({ kind: 'composer', mode: 'post' }))}
        className={cn(
          'group flex w-full cursor-pointer items-center gap-3 rounded-full text-left focus-visible:shadow-focus focus-visible:outline-none',
          isBlocked && 'opacity-50',
        )}
      >
        <FeedAvatar person={me} size={40} />
        <span className="flex h-11 min-w-0 flex-1 items-center rounded-full bg-subtle px-4 transition-colors duration-150 ease-out group-hover:bg-line/60 group-active:bg-line/60">
          <span className="truncate text-body-md text-fg-tertiary">
            <span className="md:hidden">{t('placeholderShort', { exam })}</span>
            <span className="max-md:hidden">{t('placeholder', { exam })}</span>
          </span>
        </span>
      </button>
    </div>
  );
}

'use client';

import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import { profileHref } from '../../lib/feed-routes';
import { feedPerson } from '../../lib/feed-people';
import type { FeedReel } from '../../lib/types';
import { VIEWER_CONTENT } from '../backdrop-close';
import { ExpandableCaption } from '../expandable-caption';
import { FeedAvatar } from '../feed-avatar';
import { useAgoLabel } from '../posted-time';
import { ON_DARK_FOCUS, ReelFollowButton } from './reel-controls';

type ReelCaptionProps = {
  reel: FeedReel;
  /** Partner reels say "Study partner"; others say the person's exam. */
  isPartner: boolean;
  className?: string;
};

const SHADOW = '[text-shadow:0_1px_2px_rgb(0_0_0/0.45)]';

/**
 * The bottom of a reel: avatar, name and "Final FRCA · 3 hours ago" with Follow, then the
 * caption on two lines with "See more" (and "See less" once open) when it is longer.
 */
export function ReelCaption({ reel, isPartner, className }: ReelCaptionProps) {
  const t = useTranslations('Feed.Reels');
  const author = feedPerson(reel.authorId);
  const href = profileHref(author.id);
  const ago = useAgoLabel(reel);
  const meta = isPartner ? t('partnerMeta', { ago }) : t('meta', { exam: author.exam, ago });

  return (
    <div {...VIEWER_CONTENT} className={cn('flex flex-col gap-2.5 text-white', className)}>
      <div className="flex items-center gap-2.5">
        <PrefetchLink
          href={href}
          aria-label={t('openProfile', { name: author.name })}
          className={cn(
            'shrink-0 rounded-full transition-transform duration-150 ease-out active:scale-95',
            ON_DARK_FOCUS,
          )}
        >
          <FeedAvatar person={author} size={40} className="md:size-8 md:text-caption" />
        </PrefetchLink>
        <div className="flex min-w-0 flex-col">
          <PrefetchLink
            href={href}
            className={cn(
              'truncate rounded-sm text-body-md font-medium hover:underline',
              SHADOW,
              ON_DARK_FOCUS,
            )}
          >
            {author.name}
          </PrefetchLink>
          <span className={cn('truncate text-caption text-white/80', SHADOW)}>{meta}</span>
        </div>
        <ReelFollowButton person={author} className="ml-2" />
      </div>
      <ExpandableCaption
        text={reel.caption}
        lines={2}
        maxChars={60}
        isOnDark
        className={cn('text-body-sm md:text-[13px] md:leading-[18px]', SHADOW)}
      />
    </div>
  );
}

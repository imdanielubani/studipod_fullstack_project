'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useLayoutEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utilities/cn';

import { profileHref } from '../../lib/feed-routes';
import { feedPerson } from '../../lib/sample-feed';
import type { FeedReel } from '../../lib/types';
import { FeedAvatar } from '../feed-avatar';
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
 * caption on two lines with "more" (and "less" once open) when it is longer.
 */
export function ReelCaption({ reel, isPartner, className }: ReelCaptionProps) {
  const t = useTranslations('Feed.Reels');
  const author = feedPerson(reel.authorId);
  const href = profileHref(author.id);
  const textRef = useRef<HTMLParagraphElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isLong, setIsLong] = useState(false);

  useLayoutEffect(() => {
    const element = textRef.current;
    if (!element || isOpen) return;
    setIsLong(element.scrollHeight > element.clientHeight + 1);
  }, [isOpen, reel.caption]);

  const meta = isPartner
    ? t('partnerMeta', { ago: reel.ago })
    : t('meta', { exam: author.exam, ago: reel.ago });

  return (
    <div className={cn('flex flex-col gap-2.5 text-white', className)}>
      <div className="flex items-center gap-2.5">
        <Link
          href={href}
          aria-label={t('openProfile', { name: author.name })}
          className={cn(
            'shrink-0 rounded-full transition-transform duration-150 ease-out active:scale-95',
            ON_DARK_FOCUS,
          )}
        >
          <FeedAvatar person={author} size={40} className="md:size-8 md:text-caption" />
        </Link>
        <div className="flex min-w-0 flex-col">
          <Link
            href={href}
            className={cn(
              'truncate rounded-sm text-body-md font-medium hover:underline',
              SHADOW,
              ON_DARK_FOCUS,
            )}
          >
            {author.name}
          </Link>
          <span className={cn('truncate text-caption text-white/80', SHADOW)}>{meta}</span>
        </div>
        <ReelFollowButton person={author} className="ml-2" />
      </div>
      <div className={cn('text-body-sm md:text-[13px] md:leading-[18px]', SHADOW)}>
        <p ref={textRef} className={cn('whitespace-pre-line', !isOpen && 'line-clamp-2')}>
          {reel.caption}
        </p>
        {isLong || isOpen ? (
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={(event) => {
              event.stopPropagation();
              setIsOpen((value) => !value);
            }}
            className={cn(
              'cursor-pointer rounded-sm font-medium text-white/85 hover:text-white',
              ON_DARK_FOCUS,
            )}
          >
            {isOpen ? t('less') : t('more')}
          </button>
        ) : null}
      </div>
    </div>
  );
}

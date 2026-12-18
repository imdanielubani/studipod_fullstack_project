'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import { feedPerson } from '../../lib/sample-feed';
import type { FeedPost } from '../../lib/types';
import { FeedAvatar } from '../feed-avatar';

type NewPostsPillProps = {
  /** Their authors' photos show in the pill; the API sends only how many. */
  posts: readonly FeedPost[];
  /** How many, when it isn't `posts.length`. */
  count?: number;
  onShow: () => void;
};

/**
 * "3 new posts" (design "New posts pill"): stays at the top of the feed while you scroll and
 * slides down 12px as it fades in over 200ms. Tapping it scrolls to the top and shows them.
 * Phones keep it under the 56px top bar.
 */
export function NewPostsPill({ posts, count = posts.length, onShow }: NewPostsPillProps) {
  const t = useTranslations('Feed.Home');
  const authors = [...new Set(posts.map((post) => post.authorId))].slice(0, 3).map(feedPerson);
  return (
    <div className="pointer-events-none sticky top-[68px] z-20 -mb-10 flex h-10 justify-center md:top-3">
      <button
        type="button"
        onClick={onShow}
        aria-label={t('newPostsLabel', { count })}
        className={cn(
          'pointer-events-auto flex h-10 animate-pill-in cursor-pointer items-center gap-2 rounded-full bg-action-primary py-1.5 pr-3.5 text-body-sm font-medium text-on-brand shadow-elevation-md transition-[background-color,transform] duration-150 ease-out hover:bg-action-hover focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.97]',
          authors.length === 0 ? 'pl-3.5' : 'pl-2',
        )}
      >
        <span aria-hidden className={cn('flex -space-x-1.5', authors.length === 0 && 'hidden')}>
          {authors.map((author) => (
            <FeedAvatar
              key={author.name}
              person={author}
              size={28}
              className="ring-2 ring-action-primary"
            />
          ))}
        </span>
        {t('newPosts', { count })}
      </button>
    </div>
  );
}

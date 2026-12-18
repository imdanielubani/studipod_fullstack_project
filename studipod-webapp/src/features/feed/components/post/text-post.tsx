'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import type { FeedPost } from '../../lib/types';

/** Up to this many characters a text post shows in the larger size. */
const SHORT_TEXT = 140;

/** A post with words and no photos or videos. */
export const isTextPost = (post: Pick<FeedPost, 'media'>): boolean => post.media.length === 0;

/** Lets the viewer leave wheel and arrow keys to the text while it scrolls. */
export const TEXT_POST_ATTRIBUTE = 'data-viewer-text';

/**
 * A text post where its photos would be (the viewer and the post page): the words on a
 * brand-tinted panel, larger when short, scrolling inside the panel when long.
 */
export function TextPostSurface({ text, className }: { text: string; className?: string }) {
  const t = useTranslations('Feed.Viewer');
  const isShort = text.length <= SHORT_TEXT;
  return (
    <div
      {...{ [TEXT_POST_ATTRIBUTE]: '' }}
      role="region"
      aria-label={t('textPost')}
      // Long text scrolls, so it can be reached with the keyboard.
      tabIndex={0}
      className={cn(
        'flex size-full overflow-y-auto overscroll-contain bg-brand-soft px-6 py-8 text-fg focus-visible:shadow-[inset_0_0_0_3px_rgb(37_99_235/0.6)] focus-visible:outline-none md:px-8',
        className,
      )}
    >
      <p
        className={cn(
          'm-auto w-full break-words whitespace-pre-line',
          isShort ? 'text-h4 font-medium md:text-h3' : 'text-body-lg',
        )}
      >
        {text}
      </p>
    </div>
  );
}

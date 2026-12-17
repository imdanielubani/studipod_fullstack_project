'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { FEED_ROUTES } from '../../lib/feed-routes';

type PostUnavailableProps = {
  /** White text on the viewer's dark background. */
  onDark?: boolean;
  /** Runs as Back to Feed is followed (the viewer closes itself). */
  onBack?: () => void;
  className?: string;
};

/**
 * "This post isn’t available": the link was to a post that was deleted, never existed, or
 * whose author you blocked. Offers the way back to the Feed. Pops in once.
 */
export function PostUnavailable({ onDark, onBack, className }: PostUnavailableProps) {
  const t = useTranslations('Feed.Viewer');
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        'flex w-full max-w-[480px] animate-pop flex-col items-center gap-3 rounded-2xl px-6 py-10 text-center md:gap-4 md:p-10',
        onDark ? 'bg-white/5 text-white' : 'border border-line bg-surface text-fg',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'grid size-14 place-items-center rounded-full md:size-16',
          onDark ? 'bg-white/10 text-white' : 'bg-brand-soft text-icon-brand',
        )}
      >
        <ShellIcon name="eye-off" size={28} />
      </span>
      <h1 id={titleId} className="text-h3 font-semibold">
        {t('unavailableTitle')}
      </h1>
      <p className={cn('text-body-md', onDark ? 'text-white/75' : 'text-fg-secondary')}>
        {t('unavailableBody')}
      </p>
      <Link
        href={FEED_ROUTES.feed}
        onClick={onBack}
        className={cn(buttonVariants({ size: 'md' }), 'mt-2 h-12 w-full md:h-10 md:w-auto')}
      >
        {t('backToFeed')}
      </Link>
    </section>
  );
}

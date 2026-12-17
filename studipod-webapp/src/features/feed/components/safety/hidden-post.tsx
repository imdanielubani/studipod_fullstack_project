'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { useFeedStore } from '../../lib/feed-store';
import { feedPerson } from '../../lib/sample-feed';
import type { FeedPost } from '../../lib/types';
import { useSafetyToasts } from './use-safety-toasts';

/** Hiding and un-hiding collapse over 220ms (design motion notes). */
export const COLLAPSE_MS = 220;

/**
 * "Post hidden" (design 20B section 8, "Post hidden"): shown in the feed where the post was,
 * with Mute for the author and Undo. It grows in from 96% as the post collapses; Undo folds
 * it away again (220ms) before the post comes back.
 */
export function HiddenPostNotice({ post }: { post: FeedPost }) {
  const t = useTranslations('Feed.Hidden');
  const titleId = useId();
  const toasts = useSafetyToasts();
  const author = feedPerson(post.authorId);
  const isMuted = useFeedStore((state) => !!state.muted[author.id]);
  const mute = useFeedStore((state) => state.mute);
  const unhidePost = useFeedStore((state) => state.unhidePost);
  const [isLeaving, setIsLeaving] = useState(false);

  const undo = () => {
    setIsLeaving(true);
    window.setTimeout(() => unhidePost(post.id), COLLAPSE_MS);
  };

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        // Phones: a grey card inset from the edges, Undo first (design Post hidden).
        'm-4 flex origin-top flex-col gap-3 rounded-xl border border-line bg-subtle px-4 py-3.5 md:m-0 md:flex-row md:items-center md:rounded-2xl md:bg-surface',
        isLeaving
          ? 'animate-out animation-duration-220 fade-out-0 fill-mode-forwards zoom-out-95'
          : 'animate-in animation-duration-220 fade-in-0 zoom-in-[0.96]',
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 md:items-center">
        <span
          aria-hidden
          className="grid size-5 shrink-0 place-items-center text-icon-strong md:size-10 md:rounded-full md:bg-subtle"
        >
          <ShellIcon name="eye-off" size={20} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 id={titleId} className="text-body-md font-medium text-fg">
            {t('title')}
          </h3>
          <p className="text-body-sm text-fg-secondary">{t('body', { name: author.name })}</p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2 pl-8 md:pl-0">
        <Button
          variant="secondary"
          size="sm"
          disabled={isMuted}
          aria-label={isMuted ? t('muted') : t('muteName', { name: author.name })}
          onClick={() => {
            mute(author.id);
            toasts.muted(author);
          }}
        >
          {isMuted ? (
            t('muted')
          ) : (
            <>
              <span className="md:hidden">{t('muteName', { name: author.name })}</span>
              <span className="max-md:hidden">{t('mute')}</span>
            </>
          )}
        </Button>
        <Button
          size="sm"
          onClick={undo}
          disabled={isLeaving}
          aria-label={t('undoLabel', { name: author.name })}
          className="bg-brand-soft text-link shadow-none hover:bg-brand-soft/70 max-md:order-first"
        >
          {t('undo')}
        </Button>
      </div>
    </section>
  );
}

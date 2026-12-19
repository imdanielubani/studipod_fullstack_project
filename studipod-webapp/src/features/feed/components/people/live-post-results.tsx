'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useId, useState } from 'react';

import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { highlightParts } from '@/features/app-shell/lib/search';
import { cn } from '@/lib/utilities/cn';

import { agoText } from '../../api/adapt';
import { useFeedNow } from '../../lib/feed-clock';
import { postHref } from '../../lib/feed-routes';
import { FeedAvatar } from '../feed-avatar';
import type { LivePostResult, LivePostSearch } from './use-live-post-search';

type LivePostResultsProps = {
  query: string;
  search: LivePostSearch;
  /** Top shows the first few; the Posts tab shows them all, with Show more. */
  limit?: number;
  onOpen: () => void;
};

/**
 * Posts the server found: cards with who shared it, when, the caption with the match standing
 * out and a preview (tablet and desktop), a tile grid on phones. Each opens the post.
 */
export function LivePostResults({ query, search, limit, onOpen }: LivePostResultsProps) {
  const t = useTranslations('Feed.Search');
  const titleId = useId();
  const posts = limit === undefined ? search.posts : search.posts.slice(0, limit);
  const canShowMore = limit === undefined && search.hasMore;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3.5 md:gap-4">
      <h2 id={titleId} className="text-h4 font-semibold text-fg">
        {t('posts')}
      </h2>
      <ul className="hidden enter-stagger flex-col gap-3 md:flex">
        {posts.map((post) => (
          <li key={post.id}>
            <LivePostCard post={post} query={query} onOpen={onOpen} />
          </li>
        ))}
      </ul>
      <ul className="grid enter-stagger grid-cols-3 gap-[3px] md:hidden">
        {posts.map((post) => (
          <li key={post.id}>
            <LivePostTile post={post} onOpen={onOpen} />
          </li>
        ))}
      </ul>
      {canShowMore || search.isMoreError ? (
        <div className="flex flex-col items-center gap-1">
          {search.isMoreError ? (
            <p role="alert" className="text-body-sm text-fg-secondary">
              {t('moreError')}
            </p>
          ) : null}
          <button
            type="button"
            onClick={search.loadMore}
            disabled={search.isLoadingMore}
            className="h-9 cursor-pointer rounded-lg border border-line bg-surface px-4 text-body-md font-medium text-fg transition-[background-color,transform] duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.97] disabled:cursor-default disabled:opacity-60 motion-reduce:transition-none"
          >
            {search.isLoadingMore ? t('loadingMore') : t('showMore')}
          </button>
        </div>
      ) : null}
    </section>
  );
}

/**
 * What matched stands out in the caption (accents and case ignored, as the server does).
 * Plain parts stay text, so the caption reads as one.
 */
function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightParts(text, query).map((part, index) =>
        part.isMatch ? (
          <mark key={index} className="bg-transparent font-semibold text-link">
            {part.text}
          </mark>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

function usePostedLabel(post: LivePostResult): string {
  const now = useFeedNow();
  return now === null || !post.postedAt ? '' : agoText(post.postedAt, now);
}

/** One found post as a card that opens it (tablet and desktop). */
function LivePostCard({
  post,
  query,
  onOpen,
}: {
  post: LivePostResult;
  query: string;
  onOpen: () => void;
}) {
  const t = useTranslations('Feed.Search');
  const posted = usePostedLabel(post);
  return (
    <PrefetchLink
      href={postHref(post.id)}
      onClick={onOpen}
      className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 transition-[box-shadow,transform] duration-150 ease-out hover:shadow-elevation-sm focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.99] motion-reduce:transition-none"
    >
      <FeedAvatar person={post.author} size={40} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-body-sm text-fg-secondary">
          <span className="truncate font-semibold text-fg">
            <Highlighted text={post.author.name} query={query} />
          </span>
          {posted ? <span aria-hidden>·</span> : null}
          {posted ? <span>{posted}</span> : null}
          {post.kind === 'reel' ? (
            <span className="rounded-full bg-brand-soft px-2 text-caption font-medium text-link">
              {t('reel')}
            </span>
          ) : null}
        </span>
        <span className="line-clamp-3 text-body-md break-words text-fg">
          {post.caption ? (
            <Highlighted text={post.caption} query={query} />
          ) : (
            <span className="text-fg-secondary">
              {post.kind === 'reel' ? t('reelNoCaption') : t('postNoCaption')}
            </span>
          )}
        </span>
      </span>
      {post.thumbnailUrl ? (
        <Preview url={post.thumbnailUrl} className="size-16 rounded-lg" />
      ) : null}
    </PrefetchLink>
  );
}

/** A square tile that opens the post: its preview, else its caption (phones). */
function LivePostTile({ post, onOpen }: { post: LivePostResult; onOpen: () => void }) {
  const t = useTranslations('Feed.Search');
  return (
    <PrefetchLink
      href={postHref(post.id)}
      onClick={onOpen}
      aria-label={t('openPost', { name: post.author.name })}
      className="group relative block aspect-square overflow-hidden bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
    >
      {post.thumbnailUrl ? (
        <Preview
          url={post.thumbnailUrl}
          className="absolute inset-0 size-full transition-transform duration-150 ease-out group-active:scale-[0.98] motion-reduce:transition-none"
        />
      ) : (
        <span className="absolute inset-0 overflow-hidden bg-brand-soft p-2 text-caption font-medium text-fg">
          <span className="line-clamp-4 break-words">{post.caption || post.author.name}</span>
        </span>
      )}
      {post.kind === 'reel' ? (
        <ShellIcon
          name="video"
          size={16}
          className="absolute top-1.5 right-1.5 text-white drop-shadow"
        />
      ) : null}
    </PrefetchLink>
  );
}

/** A short-lived signed preview; a plain block when it fails to load. */
function Preview({ url, className }: { url: string; className?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (url === failedUrl) {
    return <span aria-hidden className={cn('shrink-0 bg-subtle', className)} />;
  }
  return (
    // A signed link from private storage, already sized by the backend.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      aria-hidden
      loading="lazy"
      onError={() => setFailedUrl(url)}
      className={cn('shrink-0 bg-subtle object-cover', className)}
    />
  );
}

'use client';

import { useMyPostsPrefetch } from '../../hooks/use-feed-prefetch';
import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import type { FeedCollection } from '../../lib/types';
import { collectionHref } from './profile-links';

/** Phones show the design's 80% size: a 64px ring, 56px cover and 10px label. */
const RING = 'grid size-16 shrink-0 place-items-center rounded-full border md:size-20';
const LABEL =
  'w-full truncate text-center text-[10px] leading-[13px] font-medium text-fg md:text-caption md:leading-4';
const ITEM = 'flex w-[70px] flex-col items-center gap-1.5 md:w-[88px] md:gap-2';
const FOCUS = 'focus-visible:shadow-focus focus-visible:outline-none';

/** One collection (design "Profile/Collection"): a ringed photo cover, the video mark for Reels. */
function CollectionLink({
  personId,
  collection,
}: {
  personId: string;
  collection: FeedCollection;
}) {
  const t = useTranslations('Feed.Collections');
  return (
    <Link
      href={collectionHref(personId, collection.id)}
      aria-label={t('open', { title: collection.title })}
      className={cn('group rounded-lg', ITEM, FOCUS)}
    >
      <span className={cn(RING, 'border-line bg-surface')}>
        <span className="relative grid size-14 place-items-center overflow-hidden rounded-full md:size-[70px]">
          {collection.cover ? (
            <Image
              src={collection.cover}
              alt=""
              fill
              sizes="70px"
              // API covers are short-lived signed links: shown as they are, not through the optimiser.
              unoptimized={/^https?:/.test(collection.cover)}
              className="object-cover transition-transform duration-200 ease-out group-hover:scale-105 motion-reduce:transition-none"
            />
          ) : (
            // Only text posts in it: a brand-tinted cover.
            <span aria-hidden className="absolute inset-0 bg-brand-soft" />
          )}
          {collection.kind === 'reels' ? (
            <ShellIcon name="video" size={22} className="relative text-white drop-shadow" />
          ) : null}
        </span>
      </span>
      <span aria-hidden className={LABEL}>
        {collection.title}
      </span>
    </Link>
  );
}

function NewCollection({ onAdd }: { onAdd: () => void }) {
  const t = useTranslations('Feed.Collections');
  // The editor lists your posts to pick from: they start loading on touch.
  const intent = useMyPostsPrefetch();
  return (
    <li className={ITEM}>
      <button
        {...intent}
        type="button"
        aria-label={t('newLabel')}
        onClick={onAdd}
        className={cn(
          RING,
          'cursor-pointer border-dashed border-line-strong p-1 transition-colors duration-150 ease-out md:p-[5px]',
          FOCUS,
        )}
      >
        <span className="grid size-full place-items-center rounded-full bg-subtle text-icon hover:bg-line">
          <ShellIcon name="plus" size={26} />
        </span>
      </button>
      <span aria-hidden className={LABEL}>
        {t('new')}
      </span>
    </li>
  );
}

type CollectionsRowProps = {
  personId: string;
  collections: readonly FeedCollection[];
  /** Your own profile ends with "New", which opens New collection. */
  onAdd?: () => void;
};

/** The row of collections under a profile's header; it scrolls sideways on phones. */
export function CollectionsRow({ personId, collections, onAdd }: CollectionsRowProps) {
  const t = useTranslations('Feed.Collections');
  if (collections.length === 0 && !onAdd) return null;
  return (
    <ul
      aria-label={t('label')}
      className="-mx-4 flex enter-stagger gap-3 overflow-x-auto px-4 md:mx-0 md:gap-7 md:overflow-visible md:px-0 md:pl-6"
    >
      {collections.map((collection) => (
        <li key={collection.id}>
          <CollectionLink personId={personId} collection={collection} />
        </li>
      ))}
      {onAdd ? <NewCollection onAdd={onAdd} /> : null}
    </ul>
  );
}

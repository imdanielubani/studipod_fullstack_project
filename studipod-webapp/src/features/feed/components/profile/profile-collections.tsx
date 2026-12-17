'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { cn } from '@/lib/utilities/cn';

import type { FeedCollection } from '../../lib/types';
import { collectionHref } from './profile-data';

const RING = 'grid size-[66px] shrink-0 place-items-center rounded-full border md:size-20';
const LABEL = 'w-full truncate text-center text-caption font-medium text-fg';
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
      className={cn(
        'group flex w-[66px] flex-col items-center gap-2 rounded-lg md:w-[88px]',
        FOCUS,
      )}
    >
      <span className={cn(RING, 'border-line bg-surface')}>
        <span className="relative grid size-[58px] place-items-center overflow-hidden rounded-full md:size-[70px]">
          {collection.cover ? (
            <Image
              src={collection.cover}
              alt=""
              fill
              sizes="70px"
              className="object-cover transition-transform duration-200 ease-out group-hover:scale-105 motion-reduce:transition-none"
            />
          ) : null}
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

function NewCollection() {
  const t = useTranslations('Feed.Collections');
  const dismissLabel = useTranslations('Feed.ProfileToasts')('dismiss');
  return (
    <li className="flex w-[66px] flex-col items-center gap-2 md:w-[88px]">
      <button
        type="button"
        aria-label={t('newLabel')}
        onClick={() =>
          notify.info({
            id: 'profile-new-collection',
            title: t('soonTitle'),
            description: t('soonBody'),
            dismissLabel,
          })
        }
        className={cn(
          RING,
          'cursor-pointer border-dashed border-line-strong p-[5px] transition-colors duration-150 ease-out',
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
  /** Your own profile ends with "New". */
  canAdd?: boolean;
};

/** The row of collections under a profile's header; it scrolls sideways on phones. */
export function CollectionsRow({ personId, collections, canAdd = false }: CollectionsRowProps) {
  const t = useTranslations('Feed.Collections');
  if (collections.length === 0 && !canAdd) return null;
  return (
    <ul
      aria-label={t('label')}
      className="-mx-4 flex enter-stagger gap-4 overflow-x-auto px-4 md:mx-0 md:gap-7 md:overflow-visible md:px-0 lg:pl-7"
    >
      {collections.map((collection) => (
        <li key={collection.id}>
          <CollectionLink personId={personId} collection={collection} />
        </li>
      ))}
      {canAdd ? <NewCollection /> : null}
    </ul>
  );
}

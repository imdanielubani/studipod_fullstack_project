'use client';

import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { profileHref } from '../../lib/feed-routes';
import { ME_ID } from '../../lib/feed-people';
import type { FeedCollection, FeedPerson } from '../../lib/types';
import { LiveCollectionPage } from './live-collection-page';

export function CollectionHeader({
  person,
  collection,
  count,
  actions,
}: {
  person: FeedPerson;
  collection: FeedCollection;
  count: number;
  /** Your own collection with the API: Edit and Delete. */
  actions?: ReactNode;
}) {
  const t = useTranslations('Feed.Collections');
  const isYours = person.id === ME_ID;
  return (
    <header className="flex flex-col gap-4 max-md:p-4">
      <PrefetchLink
        href={profileHref(person.id)}
        className="flex w-fit items-center gap-1.5 rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none max-md:hidden"
      >
        <ShellIcon name="chev-left" size={16} />
        <span className="sr-only">{t('back', { name: person.name })}</span>
        <span aria-hidden>{person.name}</span>
      </PrefetchLink>
      <div className="flex animate-enter items-center gap-3.5 md:gap-5">
        <span className="grid size-14 shrink-0 place-items-center rounded-full border border-line p-[3px] md:size-20">
          <span
            className={cn(
              'relative size-full overflow-hidden rounded-full',
              collection.cover ? 'bg-subtle' : 'bg-brand-soft',
            )}
          >
            {collection.cover ? (
              <Image
                src={collection.cover}
                alt=""
                fill
                sizes="80px"
                unoptimized={/^https?:/.test(collection.cover)}
                className="object-cover"
              />
            ) : null}
          </span>
        </span>
        <div className="flex min-w-0 flex-col gap-0.5 md:gap-1">
          <h1 className="text-h4 font-semibold break-words text-fg md:text-h3">
            {collection.title}
          </h1>
          <p className="text-caption text-fg-secondary md:text-body-sm">
            {isYours || count === 0
              ? t('postsCount', { count })
              : t('postsBy', { count, name: person.name })}
          </p>
        </div>
      </div>
      {actions}
    </header>
  );
}

type CollectionPageProps = { personId: string; collectionId: string };

/**
 * A collection (design "Collection (subject)", "(reels)", "(wins)", "(empty)"): its cover,
 * name and count, then its posts as the profile grid, or "Nothing in this collection yet".
 * Your own have Edit and Delete.
 */
export function CollectionPage({ personId, collectionId }: CollectionPageProps) {
  return <LiveCollectionPage personId={personId} collectionId={collectionId} />;
}

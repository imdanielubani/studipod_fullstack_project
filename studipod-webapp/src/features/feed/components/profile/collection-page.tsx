'use client';

import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { cn } from '@/lib/utilities/cn';

import { isFeedLive } from '../../api';
import { profileHref } from '../../lib/feed-routes';
import { useFeedStore } from '../../lib/feed-store';
import { findFeedPerson, findPost, ME_ID } from '../../lib/sample-feed';
import type { FeedCollection, FeedPerson, FeedPost } from '../../lib/types';
import { PROFILE_COLUMN } from './person-profile-page';
import { LiveCollectionPage } from './live-collection-page';
import { findCollection } from './profile-data';
import { PostGrid, postItems, ProfileEmpty } from './profile-grid';
import type { ProfilePreview } from './profile-preview';
import { ProfileUnavailable } from './profile-states';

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

type CollectionPageProps = { personId: string; collectionId: string; preview: ProfilePreview };

/**
 * A collection (design "Collection (subject)", "(reels)", "(wins)", "(empty)"): its cover,
 * name and count, then its posts as the profile grid, or "Nothing in this collection yet".
 * Your own come from the collections store on the sample too, with Edit and Delete.
 */
export function CollectionPage(props: CollectionPageProps) {
  if (isFeedLive() || props.personId === ME_ID) {
    return <LiveCollectionPage personId={props.personId} collectionId={props.collectionId} />;
  }
  return <SampleCollectionPage {...props} />;
}

/** Someone else's sample collections, built from their subjects, reels and wins. */
function SampleCollectionPage({ personId, collectionId, preview }: CollectionPageProps) {
  const t = useTranslations('Feed.Collections');
  const deleted = useFeedStore((state) => state.deleted);
  const person = findFeedPerson(personId);
  const collection = person ? findCollection(person, collectionId) : undefined;
  const posts =
    preview === 'empty' || !collection
      ? []
      : collection.postIds
          .filter((id) => !deleted[id])
          .map(findPost)
          .filter((post): post is FeedPost => post !== undefined);

  usePhonePageHeader({
    title: collection?.title ?? t('unavailableTitle'),
    backHref: profileHref(personId),
    hasTabBar: true,
  });

  if (!person || !collection) {
    return (
      <div className={PROFILE_COLUMN}>
        <ProfileUnavailable title={t('unavailableTitle')} body={t('unavailableBody')} />
      </div>
    );
  }

  return (
    <div className={cn(PROFILE_COLUMN, 'max-md:gap-0 md:gap-6')}>
      <CollectionHeader person={person} collection={collection} count={posts.length} />
      {posts.length === 0 ? (
        <ProfileEmpty icon="layers" title={t('emptyTitle')} body={t('emptyBody')} isCompact />
      ) : (
        <PostGrid items={postItems(posts)} label={collection.title} />
      )}
    </div>
  );
}

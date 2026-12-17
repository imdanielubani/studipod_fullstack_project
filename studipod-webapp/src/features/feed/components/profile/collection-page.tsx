'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/components/ui/icon';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';

import { profileHref } from '../../lib/feed-routes';
import { useFeedStore } from '../../lib/feed-store';
import { findFeedPerson, findPost, ME_ID } from '../../lib/sample-feed';
import type { FeedCollection, FeedPerson, FeedPost } from '../../lib/types';
import { PROFILE_COLUMN } from './person-profile-page';
import { findCollection } from './profile-data';
import { PostGrid, postItems, ProfileEmpty } from './profile-grid';
import type { ProfilePreview } from './profile-preview';
import { ProfileUnavailable } from './profile-states';

function CollectionHeader({
  person,
  collection,
  count,
}: {
  person: FeedPerson;
  collection: FeedCollection;
  count: number;
}) {
  const t = useTranslations('Feed.Collections');
  const isYours = person.id === ME_ID;
  return (
    <header className="flex flex-col gap-4 max-md:px-4">
      <Link
        href={profileHref(person.id)}
        className="flex w-fit items-center gap-1 rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none max-md:hidden"
      >
        <ShellIcon name="chev-left" size={16} />
        <span className="sr-only">{t('back', { name: person.name })}</span>
        <span aria-hidden>{person.name}</span>
      </Link>
      <div className="flex animate-enter items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-full border border-line p-[3px] md:size-[72px]">
          <span className="relative size-full overflow-hidden rounded-full bg-subtle">
            {collection.cover ? (
              <Image src={collection.cover} alt="" fill sizes="72px" className="object-cover" />
            ) : null}
          </span>
        </span>
        <div className="flex flex-col gap-0.5">
          <h1 className="text-h3 font-semibold text-fg md:text-h2">{collection.title}</h1>
          <p className="text-body-sm text-fg-secondary">
            {isYours ? t('postsCount', { count }) : t('postsBy', { count, name: person.name })}
          </p>
        </div>
      </div>
    </header>
  );
}

type CollectionPageProps = { personId: string; collectionId: string; preview: ProfilePreview };

/**
 * A collection (design "Collection (subject)", "(reels)", "(wins)", "(empty)"): its cover,
 * name and count, then its posts as the profile grid, or "Nothing in this collection yet".
 */
export function CollectionPage({ personId, collectionId, preview }: CollectionPageProps) {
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
    <div className={PROFILE_COLUMN}>
      <CollectionHeader person={person} collection={collection} count={posts.length} />
      {posts.length === 0 ? (
        <ProfileEmpty icon="layers" title={t('emptyTitle')} body={t('emptyBody')} />
      ) : (
        <PostGrid items={postItems(posts)} label={collection.title} />
      )}
    </div>
  );
}

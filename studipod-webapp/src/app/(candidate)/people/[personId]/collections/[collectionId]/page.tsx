import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { isFeedLive } from '@/features/feed/api';
import { CollectionRoute } from '@/features/feed/components/feed-routes';
import { findCollection } from '@/features/feed/components/profile/profile-data';
import { findFeedPerson } from '@/features/feed/lib/sample-feed';

type PersonCollectionPageProps = {
  params: Promise<{ personId: string; collectionId: string }>;
};

export async function generateMetadata({ params }: PersonCollectionPageProps): Promise<Metadata> {
  const { personId, collectionId } = await params;
  const t = await getTranslations('Feed.Collections');
  // With the API the server doesn't load the collection: a plain title.
  if (isFeedLive()) return { title: t('metaTitle') };
  const person = findFeedPerson(decodeURIComponent(personId));
  const collection = person ? findCollection(person, decodeURIComponent(collectionId)) : undefined;
  return {
    title: person && collection ? `${collection.title} · ${person.name}` : t('unavailableTitle'),
  };
}

/** One of someone's collections (design 20B · Feed, 10 · Profile, "Collection"). */
export default async function PersonCollectionPage({ params }: PersonCollectionPageProps) {
  const { personId, collectionId } = await params;
  return (
    <PageTransition>
      <Suspense>
        <CollectionRoute
          personId={decodeURIComponent(personId)}
          collectionId={decodeURIComponent(collectionId)}
        />
      </Suspense>
    </PageTransition>
  );
}

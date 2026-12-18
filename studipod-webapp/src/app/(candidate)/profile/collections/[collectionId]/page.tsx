import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { isFeedLive } from '@/features/feed/api';
import { CollectionRoute } from '@/features/feed/components/feed-routes';
import { findCollection } from '@/features/feed/components/profile/profile-data';
import { feedPerson, ME_ID } from '@/features/feed/lib/sample-feed';

type OwnCollectionPageProps = { params: Promise<{ collectionId: string }> };

export async function generateMetadata({ params }: OwnCollectionPageProps): Promise<Metadata> {
  const { collectionId } = await params;
  const t = await getTranslations('Feed.Collections');
  // With the API the server doesn't load the collection: a plain title.
  if (isFeedLive()) return { title: t('metaTitle') };
  const collection = findCollection(feedPerson(ME_ID), decodeURIComponent(collectionId));
  return { title: collection ? collection.title : t('unavailableTitle') };
}

/** One of your own collections, opened from your profile. */
export default async function OwnCollectionPage({ params }: OwnCollectionPageProps) {
  const { collectionId } = await params;
  return (
    <PageTransition>
      <Suspense>
        <CollectionRoute personId={ME_ID} collectionId={decodeURIComponent(collectionId)} />
      </Suspense>
    </PageTransition>
  );
}

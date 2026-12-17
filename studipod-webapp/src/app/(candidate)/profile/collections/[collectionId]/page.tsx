import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { CollectionPage } from '@/features/feed/components/profile/collection-page';
import { findCollection } from '@/features/feed/components/profile/profile-data';
import { parseProfilePreview } from '@/features/feed/components/profile/profile-preview';
import { feedPerson, ME_ID } from '@/features/feed/lib/sample-feed';

type OwnCollectionPageProps = {
  params: Promise<{ collectionId: string }>;
  searchParams: Promise<{ preview?: string | string[] }>;
};

export async function generateMetadata({ params }: OwnCollectionPageProps): Promise<Metadata> {
  const { collectionId } = await params;
  const t = await getTranslations('Feed.Collections');
  const collection = findCollection(feedPerson(ME_ID), decodeURIComponent(collectionId));
  return { title: collection ? collection.title : t('unavailableTitle') };
}

/** One of your own collections, opened from your profile. */
export default async function OwnCollectionPage({ params, searchParams }: OwnCollectionPageProps) {
  const { collectionId } = await params;
  const preview = parseProfilePreview((await searchParams).preview);
  return (
    <PageTransition>
      <CollectionPage
        key={preview}
        personId={ME_ID}
        collectionId={decodeURIComponent(collectionId)}
        preview={preview}
      />
    </PageTransition>
  );
}

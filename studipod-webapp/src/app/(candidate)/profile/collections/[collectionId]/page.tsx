import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { CollectionRoute } from '@/features/feed/components/feed-routes';
import { ME_ID } from '@/features/feed/lib/sample-feed';

type OwnCollectionPageProps = { params: Promise<{ collectionId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.Collections');
  // Your collections live in the browser (the API's, or the sample's store you can change):
  // the server doesn't load them, so a plain title.
  return { title: t('metaTitle') };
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

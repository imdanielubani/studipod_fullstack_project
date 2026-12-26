import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { CollectionRoute } from '@/features/feed/components/feed-routes';
import { ME_ID } from '@/features/feed/lib/feed-people';

type OwnCollectionPageProps = { params: Promise<{ collectionId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.Collections');
  // The server doesn't load your collections: a plain title.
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

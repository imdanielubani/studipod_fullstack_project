import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { CollectionRoute } from '@/features/feed/components/feed-routes';

type PersonCollectionPageProps = {
  params: Promise<{ personId: string; collectionId: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.Collections');
  // The server doesn't load the collection: a plain title.
  return { title: t('metaTitle') };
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

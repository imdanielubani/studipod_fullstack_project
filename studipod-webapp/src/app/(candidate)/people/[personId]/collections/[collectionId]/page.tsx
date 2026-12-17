import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { CollectionPage } from '@/features/feed/components/profile/collection-page';
import { findCollection } from '@/features/feed/components/profile/profile-data';
import { parseProfilePreview } from '@/features/feed/components/profile/profile-preview';
import { findFeedPerson } from '@/features/feed/lib/sample-feed';

type PersonCollectionPageProps = {
  params: Promise<{ personId: string; collectionId: string }>;
  searchParams: Promise<{ preview?: string | string[] }>;
};

export async function generateMetadata({ params }: PersonCollectionPageProps): Promise<Metadata> {
  const { personId, collectionId } = await params;
  const t = await getTranslations('Feed.Collections');
  const person = findFeedPerson(decodeURIComponent(personId));
  const collection = person ? findCollection(person, decodeURIComponent(collectionId)) : undefined;
  return {
    title: person && collection ? `${collection.title} · ${person.name}` : t('unavailableTitle'),
  };
}

/** One of someone's collections (design 20B · Feed, 10 · Profile, "Collection"). */
export default async function PersonCollectionPage({
  params,
  searchParams,
}: PersonCollectionPageProps) {
  const { personId, collectionId } = await params;
  const preview = parseProfilePreview((await searchParams).preview);
  return (
    <PageTransition>
      <CollectionPage
        key={preview}
        personId={decodeURIComponent(personId)}
        collectionId={decodeURIComponent(collectionId)}
        preview={preview}
      />
    </PageTransition>
  );
}

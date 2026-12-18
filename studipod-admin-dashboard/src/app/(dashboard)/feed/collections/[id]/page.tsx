import type { Metadata } from 'next';

import { CollectionReviewPage } from '@/features/feed-moderation/components/review/collection-review-page';

export const metadata: Metadata = { title: 'Feed collection' };

export default async function FeedCollectionRoute({ params }: PageProps<'/feed/collections/[id]'>) {
  const { id } = await params;
  return <CollectionReviewPage id={id} />;
}

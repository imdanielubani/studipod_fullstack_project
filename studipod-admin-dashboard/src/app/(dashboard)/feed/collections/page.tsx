import type { Metadata } from 'next';

import { CollectionsPage } from '@/features/feed-moderation/components/collections-page';

export const metadata: Metadata = { title: 'Feed collections' };

export default function FeedCollectionsRoute() {
  return <CollectionsPage />;
}

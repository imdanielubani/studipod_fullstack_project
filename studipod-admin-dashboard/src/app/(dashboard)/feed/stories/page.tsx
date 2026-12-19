import type { Metadata } from 'next';

import { StoriesPage } from '@/features/feed-moderation/components/stories-page';

export const metadata: Metadata = { title: 'Feed stories' };

export default function FeedStoriesRoute() {
  return <StoriesPage />;
}

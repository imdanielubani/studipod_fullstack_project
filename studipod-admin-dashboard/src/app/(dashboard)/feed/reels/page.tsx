import type { Metadata } from 'next';

import { ContentPage } from '@/features/feed-moderation/components/content-page';

export const metadata: Metadata = { title: 'Feed reels' };

export default function FeedReelsRoute() {
  return <ContentPage kind="reel" />;
}

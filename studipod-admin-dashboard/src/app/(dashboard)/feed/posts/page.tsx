import type { Metadata } from 'next';

import { ContentPage } from '@/features/feed-moderation/components/content-page';

export const metadata: Metadata = { title: 'Feed posts' };

export default function FeedPostsRoute() {
  return <ContentPage kind="post" />;
}

import type { Metadata } from 'next';

import { ActivityPage } from '@/features/feed-moderation/components/activity-page';

export const metadata: Metadata = { title: 'Feed activity' };

export default function FeedActivityRoute() {
  return <ActivityPage />;
}

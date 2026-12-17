import type { Metadata } from 'next';

import { CommentsPage } from '@/features/feed-moderation/components/comments-page';

export const metadata: Metadata = { title: 'Feed comments' };

export default function FeedCommentsRoute() {
  return <CommentsPage />;
}

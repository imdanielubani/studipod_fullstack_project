import type { Metadata } from 'next';

import { ReviewPage } from '@/features/feed-moderation/components/review/review-page';

export const metadata: Metadata = { title: 'Feed post' };

export default async function FeedPostRoute({ params }: PageProps<'/feed/posts/[id]'>) {
  const { id } = await params;
  return <ReviewPage area="posts" id={id} />;
}

import type { Metadata } from 'next';

import { ReviewPage } from '@/features/feed-moderation/components/review/review-page';

export const metadata: Metadata = { title: 'Feed comment' };

export default async function FeedCommentRoute({ params }: PageProps<'/feed/comments/[id]'>) {
  const { id } = await params;
  return <ReviewPage area="comments" id={id} />;
}

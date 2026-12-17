import type { Metadata } from 'next';

import { ReviewPage } from '@/features/feed-moderation/components/review/review-page';

export const metadata: Metadata = { title: 'Feed reel' };

export default async function FeedReelRoute({ params }: PageProps<'/feed/reels/[id]'>) {
  const { id } = await params;
  return <ReviewPage area="reels" id={id} />;
}

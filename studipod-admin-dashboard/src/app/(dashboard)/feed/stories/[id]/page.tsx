import type { Metadata } from 'next';

import { StoryReviewPage } from '@/features/feed-moderation/components/review/story-review-page';

export const metadata: Metadata = { title: 'Feed story' };

export default async function FeedStoryRoute({ params }: PageProps<'/feed/stories/[id]'>) {
  const { id } = await params;
  return <StoryReviewPage id={id} />;
}

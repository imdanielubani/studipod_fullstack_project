import type { Metadata } from 'next';

import { ReviewPage } from '@/features/feed-moderation/components/review/review-page';

export const metadata: Metadata = { title: 'Feed photo' };

export default async function FeedPhotoRoute({ params }: PageProps<'/feed/photos/[id]'>) {
  const { id } = await params;
  return <ReviewPage area="photos" id={id} />;
}

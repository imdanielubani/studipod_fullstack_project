import type { Metadata } from 'next';

import { PhotosPage } from '@/features/feed-moderation/components/photos-page';

export const metadata: Metadata = { title: 'Feed photos' };

export default function FeedPhotosRoute() {
  return <PhotosPage />;
}

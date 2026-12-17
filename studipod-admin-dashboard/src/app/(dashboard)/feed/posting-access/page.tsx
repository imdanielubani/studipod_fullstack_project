import type { Metadata } from 'next';

import { AccessPage } from '@/features/feed-moderation/components/access-page';

export const metadata: Metadata = { title: 'Posting access' };

export default function FeedPostingAccessRoute() {
  return <AccessPage />;
}

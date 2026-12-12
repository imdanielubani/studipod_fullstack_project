import type { Metadata } from 'next';
import { Suspense } from 'react';

import { MatchingActivityPage } from '@/features/matching-management/components/activity/activity-page';

export const metadata: Metadata = { title: 'Matching activity' };

export default function MatchingActivityRoute() {
  // The period lives in the address (?period=7d), read on the client.
  return (
    <Suspense>
      <MatchingActivityPage />
    </Suspense>
  );
}

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { SessionsPage } from '@/features/booking-management/components/sessions/sessions-page';

export const metadata: Metadata = { title: 'Sessions' };

export default function SessionsRoute() {
  // The period lives in the address (?period=7d), read on the client.
  return (
    <Suspense>
      <SessionsPage />
    </Suspense>
  );
}

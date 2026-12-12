import type { Metadata } from 'next';

import { SessionDetailPage } from '@/features/booking-management/components/detail/session-detail-page';

export const metadata: Metadata = { title: 'Session' };

export default async function SessionDetailRoute({ params }: PageProps<'/bookings/[id]'>) {
  const { id } = await params;
  return <SessionDetailPage id={id} />;
}

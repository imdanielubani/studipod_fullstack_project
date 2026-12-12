import type { Metadata } from 'next';

import { ProblemsPage } from '@/features/booking-management/components/problems/problems-page';

export const metadata: Metadata = { title: 'Booking problems' };

export default function ProblemsRoute() {
  return <ProblemsPage />;
}

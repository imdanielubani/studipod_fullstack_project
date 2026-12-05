import type { Metadata } from 'next';

import { DashboardOverviewPage } from '@/features/dashboard-overview/components/dashboard-overview-page';

export const metadata: Metadata = { title: 'Dashboard' };

export default function DashboardPage() {
  return <DashboardOverviewPage />;
}

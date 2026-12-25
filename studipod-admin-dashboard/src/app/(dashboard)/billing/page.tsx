import type { Metadata } from 'next';

import { BillingOverviewPage } from '@/features/subscription-management/components/overview/billing-overview-page';

export const metadata: Metadata = { title: 'Billing overview' };

export default function BillingRoute() {
  return <BillingOverviewPage />;
}

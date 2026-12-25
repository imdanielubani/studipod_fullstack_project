import type { Metadata } from 'next';

import { SubscriptionsPage } from '@/features/subscription-management/components/subscriptions/subscriptions-page';

export const metadata: Metadata = { title: 'Subscriptions' };

export default function SubscriptionsRoute() {
  return <SubscriptionsPage />;
}

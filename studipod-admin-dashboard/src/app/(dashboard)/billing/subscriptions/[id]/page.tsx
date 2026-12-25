import type { Metadata } from 'next';

import { SubscriptionDetailPage } from '@/features/subscription-management/components/subscriptions/subscription-detail-page';

export const metadata: Metadata = { title: 'Subscription' };

export default async function SubscriptionRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SubscriptionDetailPage id={id} />;
}

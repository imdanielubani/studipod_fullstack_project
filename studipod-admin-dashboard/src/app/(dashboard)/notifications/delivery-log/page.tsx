import type { Metadata } from 'next';

import { DeliveryLogPage } from '@/features/notification-management/components/delivery/delivery-log-page';

export const metadata: Metadata = { title: 'Delivery log' };

export default function DeliveryLogRoute() {
  return <DeliveryLogPage />;
}

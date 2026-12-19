import type { Metadata } from 'next';

import { TicketsPage } from '@/features/support-management/components/list/tickets-page';

export const metadata: Metadata = { title: 'Support tickets' };

export default function SupportTicketsRoute() {
  return <TicketsPage />;
}

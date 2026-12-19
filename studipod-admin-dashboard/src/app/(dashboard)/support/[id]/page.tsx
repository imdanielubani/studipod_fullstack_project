import type { Metadata } from 'next';

import { TicketDetailPage } from '@/features/support-management/components/detail/ticket-detail-page';

export const metadata: Metadata = { title: 'Support ticket' };

export default async function SupportTicketRoute({ params }: PageProps<'/support/[id]'>) {
  const { id } = await params;
  return <TicketDetailPage id={id} />;
}

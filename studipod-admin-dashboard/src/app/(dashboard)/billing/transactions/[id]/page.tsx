import type { Metadata } from 'next';

import { TransactionDetailPage } from '@/features/subscription-management/components/transactions/transaction-detail-page';

export const metadata: Metadata = { title: 'Payment' };

export default async function PaymentRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TransactionDetailPage id={id} />;
}

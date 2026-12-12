import type { Metadata } from 'next';

import { HistoryPage } from '@/features/moderation-management/components/history/history-page';

export const metadata: Metadata = { title: 'Moderation history' };

export default function ModerationHistoryRoute() {
  return <HistoryPage />;
}

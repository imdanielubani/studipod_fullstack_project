import type { Metadata } from 'next';

import { QueuePage } from '@/features/moderation-management/components/queue/queue-page';

export const metadata: Metadata = { title: 'Moderation queue' };

export default function ModerationQueueRoute() {
  return <QueuePage />;
}

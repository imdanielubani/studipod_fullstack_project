import type { Metadata } from 'next';
import { Suspense } from 'react';

import { TemplatesPage } from '@/features/notification-management/components/templates/templates-page';

export const metadata: Metadata = { title: 'Notification templates' };

export default function NotificationTemplatesRoute() {
  return (
    <Suspense>
      <TemplatesPage />
    </Suspense>
  );
}

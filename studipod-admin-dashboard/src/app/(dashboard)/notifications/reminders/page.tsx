import type { Metadata } from 'next';
import { Suspense } from 'react';

import { RemindersPage } from '@/features/notification-management/components/reminders/reminders-page';

export const metadata: Metadata = { title: 'Reminder rules' };

export default function ReminderRulesRoute() {
  return (
    <Suspense>
      <RemindersPage />
    </Suspense>
  );
}

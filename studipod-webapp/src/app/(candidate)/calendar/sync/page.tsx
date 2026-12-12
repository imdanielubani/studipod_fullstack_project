import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { SyncPage } from '@/features/calendar/components/sync-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Calendar.syncPanel');
  return { title: t('title') };
}

export default function CalendarSyncRoute() {
  return (
    <PageTransition>
      <SyncPage />
    </PageTransition>
  );
}

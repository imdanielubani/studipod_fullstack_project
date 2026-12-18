import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { NotificationsRoute } from '@/features/notifications/components/notifications-route';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Notifications');
  return { title: t('title') };
}

export default function Page() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <NotificationsRoute />
      </Suspense>
    </PageTransition>
  );
}

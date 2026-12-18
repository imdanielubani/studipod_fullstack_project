import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { CalendarRoute } from '@/features/calendar/components/calendar-route';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Calendar');
  return { title: t('metaTitle') };
}

export default function CalendarPage() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <CalendarRoute />
      </Suspense>
    </PageTransition>
  );
}

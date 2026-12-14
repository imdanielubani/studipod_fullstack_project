import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { AvailabilityPage } from '@/features/availability/components/availability-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Availability');
  return { title: t('title') };
}

export default function AvailabilityRoute() {
  return (
    <PageTransition>
      <AvailabilityPage />
    </PageTransition>
  );
}

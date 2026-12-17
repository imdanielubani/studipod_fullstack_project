import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { ComparePlans } from '@/features/subscriptions/components/compare-plans';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Billing');
  return { title: t('metaPlans') };
}

export default function PlansPage() {
  return (
    <PageTransition>
      <ComparePlans />
    </PageTransition>
  );
}

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { SettingsSectionRoute } from '@/features/settings/components/settings-routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Settings.Nav.items');
  return { title: t('plan') };
}

/** `/settings/plan-and-billing`: its pages below (plans, checkout, invoices) live here too. */
export default function PlanAndBillingPage() {
  return (
    <PageTransition>
      <Suspense>
        <SettingsSectionRoute section="plan" />
      </Suspense>
    </PageTransition>
  );
}

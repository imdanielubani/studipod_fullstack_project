import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { SettingsSectionPage } from '@/features/settings/components/settings-page';
import { parseSettingsPreview } from '@/features/settings/lib/sample-settings';

type PlanPageProps = { searchParams: Promise<{ preview?: string | string[] }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Settings.Nav.items');
  return { title: t('plan') };
}

/** `/settings/plan-and-billing`: its pages below (plans, checkout, invoices) live here too. */
export default async function PlanAndBillingPage({ searchParams }: PlanPageProps) {
  const preview = parseSettingsPreview((await searchParams).preview);
  return (
    <PageTransition>
      <SettingsSectionPage key={`plan-${preview}`} section="plan" preview={preview} />
    </PageTransition>
  );
}

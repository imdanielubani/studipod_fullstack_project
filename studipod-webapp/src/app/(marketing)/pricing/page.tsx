import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PricingPage } from '@/features/marketing/components/pricing-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Marketing.Pricing');
  return { title: t('metaTitle') };
}

/** `/pricing`: public, no sign-in. */
export default function Page() {
  return <PricingPage />;
}

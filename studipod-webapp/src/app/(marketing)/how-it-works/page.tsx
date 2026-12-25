import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { HowItWorksPage } from '@/features/marketing/components/how-it-works-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Marketing.HowItWorks');
  return { title: t('metaTitle') };
}

/** `/how-it-works`: public, no sign-in. */
export default function Page() {
  return <HowItWorksPage />;
}

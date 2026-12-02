import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { HomePreview } from '@/features/dashboard/components/home-preview';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('HomePreview');
  return { title: t('metaTitle') };
}

export default function HomePage() {
  return (
    <PageTransition>
      <HomePreview />
    </PageTransition>
  );
}

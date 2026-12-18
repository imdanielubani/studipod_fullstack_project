import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { HomeRoute } from '@/features/dashboard/components/home-route';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Home');
  return { title: t('metaTitle') };
}

export default function HomePage() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <HomeRoute />
      </Suspense>
    </PageTransition>
  );
}

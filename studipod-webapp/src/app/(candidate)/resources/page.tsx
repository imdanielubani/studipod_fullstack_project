import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { ResourcesRoute } from '@/features/resources/components/resources-route';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Resources');
  return { title: t('metaTitle') };
}

export default function ResourcesPage() {
  return (
    <PageTransition>
      {/* The tab is read in the browser, so the page is static. */}
      <Suspense>
        <ResourcesRoute />
      </Suspense>
    </PageTransition>
  );
}

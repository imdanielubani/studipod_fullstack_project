import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { PartnersRoute } from '@/features/matching/components/partners-route';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Partners');
  return { title: t('metaTitle') };
}

export default function PartnersPage() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <PartnersRoute />
      </Suspense>
    </PageTransition>
  );
}

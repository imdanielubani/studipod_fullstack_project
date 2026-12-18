import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { SessionsRoute } from '@/features/sessions/components/sessions-routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Sessions');
  return { title: t('metaTitle') };
}

export default function SessionsPage() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <SessionsRoute />
      </Suspense>
    </PageTransition>
  );
}

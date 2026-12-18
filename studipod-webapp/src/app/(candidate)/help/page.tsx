import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { HelpHomeRoute } from '@/features/settings/components/settings-routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Help');
  return { title: t('metaTitle') };
}

export default function HelpPage() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <HelpHomeRoute />
      </Suspense>
    </PageTransition>
  );
}

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { FeedHomeRoute } from '@/features/feed/components/feed-routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed');
  return { title: t('metaTitle') };
}

/** `/feed` (design 20B · Feed): the Feed home; `?preview=` shows a state from the design. */
export default function FeedPage() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <FeedHomeRoute />
      </Suspense>
    </PageTransition>
  );
}

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { FeedSearchRoute } from '@/features/feed/components/feed-routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.Search');
  return { title: t('metaTitle') };
}

/** Feed search: `?q=` starts with a search, `?tab=people|posts` on a results tab. */
export default function SearchPage() {
  return (
    <PageTransition>
      <Suspense>
        <FeedSearchRoute />
      </Suspense>
    </PageTransition>
  );
}

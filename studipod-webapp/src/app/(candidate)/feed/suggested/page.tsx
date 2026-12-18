import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { SuggestedRoute } from '@/features/feed/components/feed-routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.Suggested');
  return { title: t('metaTitle') };
}

/** Suggested for you: `?from=partners|everyone`, `?preview=loading|empty|error|edit`. */
export default function SuggestedPage() {
  return (
    <PageTransition>
      <Suspense>
        <SuggestedRoute />
      </Suspense>
    </PageTransition>
  );
}

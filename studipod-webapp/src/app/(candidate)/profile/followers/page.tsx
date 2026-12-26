import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { ConnectionsRoute } from '@/features/feed/components/feed-routes';
import { ME_ID } from '@/features/feed/lib/feed-people';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Profile');
  return { title: t('metaTitle') };
}

/** Phones: your followers as a page (tablet and desktop use the popup on your profile). */
export default function OwnListPage() {
  return (
    <PageTransition>
      <Suspense>
        <ConnectionsRoute personId={ME_ID} list="followers" />
      </Suspense>
    </PageTransition>
  );
}

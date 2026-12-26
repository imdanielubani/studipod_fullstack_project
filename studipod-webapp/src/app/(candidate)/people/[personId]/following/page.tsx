import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { ConnectionsRoute } from '@/features/feed/components/feed-routes';

type PersonListPageProps = { params: Promise<{ personId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.PersonProfile');
  // The name isn't known on the server: the plain "Profile" title.
  return { title: t('phoneTitle') };
}

/** Phones: someone's following as a page (tablet and desktop use the popup on their profile). */
export default async function PersonListPage({ params }: PersonListPageProps) {
  const { personId } = await params;
  return (
    <PageTransition>
      <Suspense>
        <ConnectionsRoute personId={decodeURIComponent(personId)} list="following" />
      </Suspense>
    </PageTransition>
  );
}

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { isFeedLive } from '@/features/feed/api';
import { ConnectionsRoute } from '@/features/feed/components/feed-routes';
import { findFeedPerson } from '@/features/feed/lib/sample-feed';

type PersonListPageProps = { params: Promise<{ personId: string }> };

export async function generateMetadata({ params }: PersonListPageProps): Promise<Metadata> {
  const { personId } = await params;
  const t = await getTranslations('Feed.PersonProfile');
  const person = findFeedPerson(decodeURIComponent(personId));
  // With the API the name isn't known on the server: the plain "Profile" title.
  if (!person && isFeedLive()) return { title: t('phoneTitle') };
  return { title: person ? t('metaTitle', { name: person.name }) : t('unavailableMeta') };
}

/** Phones: someone's followers as a page (tablet and desktop use the popup on their profile). */
export default async function PersonListPage({ params }: PersonListPageProps) {
  const { personId } = await params;
  return (
    <PageTransition>
      <Suspense>
        <ConnectionsRoute personId={decodeURIComponent(personId)} list="followers" />
      </Suspense>
    </PageTransition>
  );
}

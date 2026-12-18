import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { isFeedLive } from '@/features/feed/api';
import { PersonProfileRoute } from '@/features/feed/components/feed-routes';
import { FEED_ROUTES } from '@/features/feed/lib/feed-routes';
import { findFeedPerson, ME_ID } from '@/features/feed/lib/sample-feed';

type PersonPageProps = { params: Promise<{ personId: string }> };

export async function generateMetadata({ params }: PersonPageProps): Promise<Metadata> {
  const { personId } = await params;
  const t = await getTranslations('Feed.PersonProfile');
  const person = findFeedPerson(decodeURIComponent(personId));
  // With the API the name isn't known on the server: the plain "Profile" title.
  if (!person && isFeedLive()) return { title: t('phoneTitle') };
  return { title: person ? t('metaTitle', { name: person.name }) : t('unavailableMeta') };
}

/** Another candidate's profile (design 20B · Feed, 10 · Profile). Yours lives at /profile. */
export default async function PersonPage({ params }: PersonPageProps) {
  const personId = decodeURIComponent((await params).personId);
  if (personId === ME_ID) redirect(FEED_ROUTES.myProfile);
  return (
    <PageTransition>
      <Suspense>
        <PersonProfileRoute personId={personId} />
      </Suspense>
    </PageTransition>
  );
}

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { PersonProfileRoute } from '@/features/feed/components/feed-routes';
import { FEED_ROUTES } from '@/features/feed/lib/feed-routes';
import { ME_ID } from '@/features/feed/lib/feed-people';

type PersonPageProps = { params: Promise<{ personId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.PersonProfile');
  // The name isn't known on the server: the plain "Profile" title.
  return { title: t('phoneTitle') };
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

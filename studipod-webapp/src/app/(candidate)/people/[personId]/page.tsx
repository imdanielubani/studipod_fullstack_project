import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { isFeedLive } from '@/features/feed/api';
import { PersonProfilePage } from '@/features/feed/components/profile/person-profile-page';
import { parseProfilePreview } from '@/features/feed/components/profile/profile-preview';
import { FEED_ROUTES } from '@/features/feed/lib/feed-routes';
import { findFeedPerson, ME_ID } from '@/features/feed/lib/sample-feed';

type PersonPageProps = {
  params: Promise<{ personId: string }>;
  searchParams: Promise<{ preview?: string | string[] }>;
};

export async function generateMetadata({ params }: PersonPageProps): Promise<Metadata> {
  const { personId } = await params;
  const t = await getTranslations('Feed.PersonProfile');
  const person = findFeedPerson(decodeURIComponent(personId));
  // With the API the name isn't known on the server: the plain "Profile" title.
  if (!person && isFeedLive()) return { title: t('phoneTitle') };
  return { title: person ? t('metaTitle', { name: person.name }) : t('unavailableMeta') };
}

/** Another candidate's profile (design 20B · Feed, 10 · Profile). Yours lives at /profile. */
export default async function PersonPage({ params, searchParams }: PersonPageProps) {
  const personId = decodeURIComponent((await params).personId);
  if (personId === ME_ID) redirect(FEED_ROUTES.myProfile);
  const preview = parseProfilePreview((await searchParams).preview);
  return (
    <PageTransition>
      {/* Keyed so another person or ?preview= starts fresh. */}
      <PersonProfilePage key={`${personId}-${preview}`} personId={personId} preview={preview} />
    </PageTransition>
  );
}

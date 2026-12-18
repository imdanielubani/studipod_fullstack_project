import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { isFeedLive } from '@/features/feed/api';
import { ConnectionsPage } from '@/features/feed/components/profile/connections-page';
import { parseProfilePreview } from '@/features/feed/components/profile/profile-preview';
import { findFeedPerson } from '@/features/feed/lib/sample-feed';

type PersonListPageProps = {
  params: Promise<{ personId: string }>;
  searchParams: Promise<{ preview?: string | string[] }>;
};

export async function generateMetadata({ params }: PersonListPageProps): Promise<Metadata> {
  const { personId } = await params;
  const t = await getTranslations('Feed.PersonProfile');
  const person = findFeedPerson(decodeURIComponent(personId));
  // With the API the name isn't known on the server: the plain "Profile" title.
  if (!person && isFeedLive()) return { title: t('phoneTitle') };
  return { title: person ? t('metaTitle', { name: person.name }) : t('unavailableMeta') };
}

/** Phones: someone's followers as a page (tablet and desktop use the popup on their profile). */
export default async function PersonListPage({ params, searchParams }: PersonListPageProps) {
  const { personId } = await params;
  const preview = parseProfilePreview((await searchParams).preview);
  return (
    <PageTransition>
      <ConnectionsPage personId={decodeURIComponent(personId)} list="followers" preview={preview} />
    </PageTransition>
  );
}

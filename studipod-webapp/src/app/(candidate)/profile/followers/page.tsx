import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { ConnectionsPage } from '@/features/feed/components/profile/connections-page';
import { parseProfilePreview } from '@/features/feed/components/profile/profile-preview';
import { ME_ID } from '@/features/feed/lib/sample-feed';

type OwnListPageProps = { searchParams: Promise<{ preview?: string | string[] }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Profile');
  return { title: t('metaTitle') };
}

/** Phones: your followers as a page (tablet and desktop use the popup on your profile). */
export default async function OwnListPage({ searchParams }: OwnListPageProps) {
  const preview = parseProfilePreview((await searchParams).preview);
  return (
    <PageTransition>
      <ConnectionsPage personId={ME_ID} list="followers" preview={preview} />
    </PageTransition>
  );
}

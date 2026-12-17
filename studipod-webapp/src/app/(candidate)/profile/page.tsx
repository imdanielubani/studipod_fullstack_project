import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { parseProfilePreview } from '@/features/feed/components/profile/profile-preview';
import { ProfilePage } from '@/features/profile/components/profile-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Profile');
  return { title: t('metaTitle') };
}

type AccountPageProps = {
  searchParams: Promise<{ preview?: string | string[] }>;
};

export default async function AccountPage({ searchParams }: AccountPageProps) {
  const preview = parseProfilePreview((await searchParams).preview);
  return (
    <PageTransition>
      {/* Keyed so switching ?preview= starts that state fresh. */}
      <ProfilePage key={preview} preview={preview} />
    </PageTransition>
  );
}

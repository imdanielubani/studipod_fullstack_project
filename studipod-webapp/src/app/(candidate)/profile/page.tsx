import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { ProfilePage } from '@/features/profile/components/profile-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Profile');
  return { title: t('metaTitle') };
}

export default function AccountPage() {
  return (
    <PageTransition>
      <ProfilePage />
    </PageTransition>
  );
}

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { ProfileRoute } from '@/features/profile/components/profile-route';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Profile');
  return { title: t('metaTitle') };
}

export default function AccountPage() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <ProfileRoute />
      </Suspense>
    </PageTransition>
  );
}

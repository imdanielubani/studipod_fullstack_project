import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { GroupsRoute } from '@/features/groups/components/groups-route';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Groups');
  return { title: t('metaTitle') };
}

export default function GroupsPage() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <GroupsRoute />
      </Suspense>
    </PageTransition>
  );
}

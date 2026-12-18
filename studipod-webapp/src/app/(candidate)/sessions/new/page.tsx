import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { NewSessionRoute } from '@/features/sessions/components/sessions-routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Sessions.newSession');
  return { title: t('metaTitle') };
}

/** `?with=` invites a partner; `?date=&start=` starts on a free slot; `?type=now` is instant. */
export default function NewSessionPage() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <NewSessionRoute />
      </Suspense>
    </PageTransition>
  );
}

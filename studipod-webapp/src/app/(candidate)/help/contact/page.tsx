import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { ContactSupportRoute } from '@/features/settings/components/settings-routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Help.Contact');
  return { title: t('title') };
}

export default function ContactPage() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <ContactSupportRoute />
      </Suspense>
    </PageTransition>
  );
}

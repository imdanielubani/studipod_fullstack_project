import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { ExamDirectoryRoute } from '@/features/examinations/components/exam-routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('ExamDirectory');
  return { title: t('metaTitle') };
}

export default function ExamDirectoryPage() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <ExamDirectoryRoute />
      </Suspense>
    </PageTransition>
  );
}

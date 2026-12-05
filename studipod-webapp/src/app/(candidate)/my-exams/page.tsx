import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { MyExams } from '@/features/examinations/components/my-exams';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Exams');
  return { title: t('metaTitle') };
}

export default function MyExamsPage() {
  return (
    <PageTransition>
      <MyExams />
    </PageTransition>
  );
}

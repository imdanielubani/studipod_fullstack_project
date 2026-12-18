import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { MyExamRoute } from '@/features/examinations/components/exam-routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Exams');
  return { title: t('metaTitle') };
}

type ExamPageProps = { params: Promise<{ examId: string }> };

export default async function ExamPage({ params }: ExamPageProps) {
  const { examId } = await params;
  return (
    <PageTransition>
      <Suspense>
        <MyExamRoute key={examId} examId={examId} />
      </Suspense>
    </PageTransition>
  );
}

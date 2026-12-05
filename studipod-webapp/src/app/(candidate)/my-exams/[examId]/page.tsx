import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { MyExamPage } from '@/features/examinations/components/exam-detail';
import { parseDetailTab } from '@/features/examinations/lib/exam-detail-tabs';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Exams');
  return { title: t('metaTitle') };
}

type ExamPageProps = {
  params: Promise<{ examId: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
};

export default async function ExamPage({ params, searchParams }: ExamPageProps) {
  const [{ examId }, { tab }] = await Promise.all([params, searchParams]);
  return (
    <PageTransition>
      <MyExamPage key={examId} examId={examId} initialTab={parseDetailTab(tab)} />
    </PageTransition>
  );
}

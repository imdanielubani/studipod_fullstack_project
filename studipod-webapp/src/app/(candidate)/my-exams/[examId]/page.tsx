import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { PageTransition } from '@/components/motion/page-transition';
import { ExamDetail } from '@/features/examinations/components/exam-detail';
import { ExamDetailSkeleton } from '@/features/examinations/components/exams-states';
import { findSampleExam, parseDetailTab } from '@/features/examinations/lib/sample-exams';

type ExamPageProps = {
  params: Promise<{ examId: string }>;
  searchParams: Promise<{ tab?: string | string[]; preview?: string | string[] }>;
};

export async function generateMetadata({ params }: ExamPageProps): Promise<Metadata> {
  const exam = findSampleExam((await params).examId);
  return exam ? { title: exam.name } : {};
}

export default async function ExamPage({ params, searchParams }: ExamPageProps) {
  const exam = findSampleExam((await params).examId);
  if (!exam) notFound();
  const { tab, preview } = await searchParams;
  return (
    <PageTransition>
      {preview === 'loading' ? (
        <ExamDetailSkeleton />
      ) : (
        <ExamDetail key={exam.id} exam={exam} initialTab={parseDetailTab(tab)} />
      )}
    </PageTransition>
  );
}

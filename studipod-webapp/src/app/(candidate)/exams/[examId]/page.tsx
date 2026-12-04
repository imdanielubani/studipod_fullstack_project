import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { PageTransition } from '@/components/motion/page-transition';
import { DirectoryExamDetail } from '@/features/examinations/components/directory/directory-exam-detail';
import { DirectoryDetailSkeleton } from '@/features/examinations/components/directory/directory-states';
import { findDirectoryExam } from '@/features/examinations/lib/directory-exams';

type DirectoryExamPageProps = {
  params: Promise<{ examId: string }>;
  searchParams: Promise<{ preview?: string | string[] }>;
};

export async function generateMetadata({ params }: DirectoryExamPageProps): Promise<Metadata> {
  const exam = findDirectoryExam((await params).examId);
  return exam ? { title: exam.name } : {};
}

export default async function DirectoryExamPage({ params, searchParams }: DirectoryExamPageProps) {
  const exam = findDirectoryExam((await params).examId);
  if (!exam) notFound();
  const { preview } = await searchParams;
  return (
    <PageTransition>
      {preview === 'loading' ? (
        <DirectoryDetailSkeleton />
      ) : (
        <DirectoryExamDetail key={exam.id} exam={exam} />
      )}
    </PageTransition>
  );
}

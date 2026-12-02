import type { Metadata } from 'next';

import { ExamCataloguePage } from '@/features/examination-management/components/exams/exam-catalogue-page';

export const metadata: Metadata = { title: 'Exam catalogue' };

export default function ExaminationsPage() {
  return <ExamCataloguePage />;
}

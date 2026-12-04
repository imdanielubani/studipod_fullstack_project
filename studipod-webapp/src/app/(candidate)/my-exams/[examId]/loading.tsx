import { ExamDetailSkeleton } from '@/features/examinations/components/exams-states';

/** While an exam loads: breadcrumb, header and two columns of card skeletons. */
export default function ExamLoading() {
  return <ExamDetailSkeleton />;
}

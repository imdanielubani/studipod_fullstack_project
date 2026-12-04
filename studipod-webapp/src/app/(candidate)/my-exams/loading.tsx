import { ExamsListSkeleton } from '@/features/examinations/components/exams-states';

/** While My examinations loads, the shell stays and an exam-shaped skeleton fills the page. */
export default function MyExamsLoading() {
  return <ExamsListSkeleton />;
}

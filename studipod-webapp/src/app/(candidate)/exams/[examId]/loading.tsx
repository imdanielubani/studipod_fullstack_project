import { DirectoryDetailSkeleton } from '@/features/examinations/components/directory/directory-states';

/** While an exam's page loads, the shell stays and a detail-shaped skeleton fills the page. */
export default function DirectoryExamLoading() {
  return <DirectoryDetailSkeleton />;
}

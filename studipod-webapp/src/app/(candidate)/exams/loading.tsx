import { DirectorySkeleton } from '@/features/examinations/components/directory/directory-states';

/** While the Exam directory loads, the shell stays and card skeletons fill the page. */
export default function ExamDirectoryLoading() {
  return <DirectorySkeleton />;
}

import { PageTransition } from '@/components/motion/page-transition';
import { DirectoryExamPage } from '@/features/examinations/components/directory/directory-exam-detail';

type DirectoryExamRouteProps = {
  params: Promise<{ examId: string }>;
};

export default async function DirectoryExamRoute({ params }: DirectoryExamRouteProps) {
  const { examId } = await params;
  return (
    <PageTransition>
      <DirectoryExamPage key={examId} examId={examId} />
    </PageTransition>
  );
}

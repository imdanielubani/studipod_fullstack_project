import { PageSkeleton } from '@/features/app-shell/components/page-states';

/** While a page loads, the shell stays and skeletons fill the content. */
export default function Loading() {
  return <PageSkeleton />;
}

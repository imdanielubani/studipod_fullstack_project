import { HomeSkeleton } from '@/features/dashboard/components/home-skeleton';

/** While Home loads, the shell stays and Home-shaped skeletons fill the content. */
export default function HomeLoading() {
  return <HomeSkeleton />;
}

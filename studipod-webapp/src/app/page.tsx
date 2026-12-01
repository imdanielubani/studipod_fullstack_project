import { SplashScreen } from '@/features/splash/components/splash-screen';
import { SplashView } from '@/features/splash/components/splash-view';
import type { LaunchPhase } from '@/features/splash/hooks/use-launch-status';

const PREVIEW_PHASES: readonly LaunchPhase[] = ['launch', 'loading', 'slow', 'offline'];

type SplashPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** App start (manifest start_url): the splash decides where the candidate goes next. */
export default async function SplashPage({ searchParams }: SplashPageProps) {
  const year = new Date().getFullYear();

  // Development only: /?state=slow (or launch, loading, offline) pins one design state
  // for review. Production builds never read the query, so the page stays static.
  if (process.env.NODE_ENV === 'development') {
    const { state } = await searchParams;
    const preview = PREVIEW_PHASES.find((phase) => phase === state);
    if (preview) return <SplashView phase={preview} year={year} />;
  }

  return <SplashScreen year={year} />;
}

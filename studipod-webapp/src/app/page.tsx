import { SplashScreen, SplashView, type LaunchPhase } from '@/features/splash';

const PREVIEW_PHASES: readonly LaunchPhase[] = ['launch', 'loading', 'slow', 'offline'];

type SplashPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * App start: the installed app's start_url and the address typed in a browser both land
 * here, so the splash shows on every open (docs/features/splash-screen.md).
 */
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

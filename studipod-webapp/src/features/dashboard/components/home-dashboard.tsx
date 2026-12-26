'use client';

import { useTranslations } from 'next-intl';

import { useSessionStore } from '@/stores/session-store';

import { SessionsSync } from '@/features/sessions/components/sessions-sync';
import { useSessionsToday } from '@/features/sessions/components/use-sessions-today';
import { useBookingRules, useSessionsStore } from '@/features/sessions/lib/sessions-store';

import { useMainExam } from '../hooks/use-home';
import { dateOfClock } from '../hooks/use-home-clock';
import { nextSession } from '../lib/home-model';
import { examLineOf } from '../lib/home-view';
import { HomeSkeleton } from './home-skeleton';
import { HomeIntro } from './intro/home-intro';
import { LiveGroupsCard, LivePartnersCard, LiveProfileCard, LiveWelcomeBand } from './live-home';
import { NextSessionCard } from './next-session-card';
import { HomeRatePrompt } from './rate-session-card';

type HomeDashboardProps = {
  /** Help › "Take the tour again": the welcome popup and tour show again, nothing saved. */
  isTourReplay?: boolean;
};

/**
 * Home dashboard (design 12): what a candidate sees after logging in — their next session,
 * who to practise with, study groups and their profile. Kept short on purpose.
 *
 * Layout follows the space Home actually gets (a container query), not the window: two
 * columns (fluid + 352px) once the content is 1000px wide, one column below that. Phones
 * hide the profile card; tablets show it full width between partners and groups.
 *
 * An account that hasn't seen it yet gets the welcome popup and optional tour (`HomeIntro`).
 *
 * Data: every card reads the API: sessions from the shared sessions store, the exam from My
 * exams, this week's figures and profile completion from Home, unread conversations from
 * Messages, suggestions from Find partners and open groups from Groups (see `live-home.tsx`).
 *
 * A completed session whose feedback is still open adds "How was your session with …?"
 * under the band (`HomeRatePrompt`).
 *
 * Motion: the band and cards rise in one after another the first time the page opens.
 */
export function HomeDashboard({ isTourReplay = false }: HomeDashboardProps) {
  const t = useTranslations('Home');
  const candidate = useSessionStore((state) => state.session?.candidate);
  // The same clock and sessions as Calendar and Sessions.
  const now = dateOfClock(useSessionsToday());
  const upcoming = useSessionsStore((state) => state.upcoming);
  const history = useSessionsStore((state) => state.history);
  const requests = useSessionsStore((state) => state.requests);
  const sessionsStatus = useSessionsStore((state) => state.status);
  const retrySessions = useSessionsStore((state) => state.retry);
  const { joinOpensMinutes } = useBookingRules();
  const mainExam = useMainExam(true);

  if (sessionsStatus === 'loading') {
    return (
      <>
        <SessionsSync />
        <HomeSkeleton />
      </>
    );
  }

  // Someone with no sessions of any kind yet.
  const isNewCandidate =
    sessionsStatus === 'ready' &&
    upcoming.length === 0 &&
    history.length === 0 &&
    requests.length === 0;
  const canBook = candidate?.emailVerified ?? false;
  const next = nextSession(upcoming, now, joinOpensMinutes);
  let sessionStatus: 'session' | 'empty' | 'error' = next ? 'session' : 'empty';
  if (sessionsStatus === 'error') sessionStatus = 'error';

  const exam = mainExam.data ? examLineOf(mainExam.data, now) : null;
  const examName = exam?.name ?? t('yourExam');

  const band = {
    firstName: candidate?.firstName,
    now,
    exam,
    isExamLoading: mainExam.isPending,
    session: next?.timing ?? null,
    isNewCandidate,
    canBook,
  };

  return (
    <div className="@container/home flex enter-stagger flex-col gap-4 md:gap-6">
      <SessionsSync />
      <LiveWelcomeBand {...band} upcomingCount={upcoming.length} />

      {/* A session waiting for a rating: under the band, above the cards, at every size. */}
      <HomeRatePrompt />

      <div className="flex flex-col gap-4 md:gap-6 @min-[1000px]/home:flex-row @min-[1000px]/home:items-stretch">
        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-6">
          <NextSessionCard status={sessionStatus} next={next} onRetry={() => retrySessions?.()} />
          <LivePartnersCard examName={examName} />
        </div>
        {/* Below partners when narrow; the 352px right column when wide, groups filling it. */}
        <div className="flex flex-col gap-4 md:gap-6 @min-[1000px]/home:w-[352px] @min-[1000px]/home:shrink-0">
          <LiveProfileCard />
          <LiveGroupsCard isNewCandidate={isNewCandidate} className="flex-1" />
        </div>
      </div>

      <HomeIntro isForced={isTourReplay} firstName={candidate?.firstName} exam={examName} />
    </div>
  );
}

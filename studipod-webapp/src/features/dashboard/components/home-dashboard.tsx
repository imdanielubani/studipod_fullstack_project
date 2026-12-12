'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Alert, AlertAction } from '@/components/ui/alert';
import { ROUTES } from '@/constants/routes';
import { useSessionStore } from '@/stores/session-store';

import { SessionsSync } from '@/features/sessions/components/sessions-sync';
import { useSessionsToday } from '@/features/sessions/components/use-sessions-today';
import { useBookingRules, useSessionsStore } from '@/features/sessions/lib/sessions-store';

import { dateOfClock } from '../hooks/use-home-clock';
import {
  isIntroPreview,
  isNewCandidatePreview,
  nextSession,
  sampleGroups,
  samplePartners,
  SAMPLE_EXAM,
  type HomePreview,
} from '../lib/sample-home';
import { HomeSkeleton } from './home-skeleton';
import { HomeIntro } from './intro/home-intro';
import { NextSessionCard } from './next-session-card';
import { PartnersCard } from './partners-card';
import { ProfileCard } from './profile-card';
import { StudyGroupsCard } from './study-groups-card';
import { WelcomeBand } from './welcome-band';

type HomeDashboardProps = {
  /** Which state of the design to show while Home runs on sample data. */
  preview?: HomePreview;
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
 * Motion: the band and cards rise in one after another the first time the page opens.
 */
export function HomeDashboard({ preview = 'default' }: HomeDashboardProps) {
  const t = useTranslations('Home');
  const candidate = useSessionStore((state) => state.session?.candidate);
  // The same clock and sessions as Calendar and Sessions, moved onto today.
  const now = dateOfClock(useSessionsToday());
  const upcoming = useSessionsStore((state) => state.upcoming);
  const [hasSessionsError, setHasSessionsError] = useState(preview === 'error');
  const sessionsStatus = useSessionsStore((state) => state.status);
  const retrySessions = useSessionsStore((state) => state.retry);
  const { joinOpensMinutes } = useBookingRules();
  // With the API, its loading and error states lead unless `?preview=` asks for one.
  const isLive = sessionsStatus !== 'sample' && preview === 'default';

  if (preview === 'loading' || (isLive && sessionsStatus === 'loading')) {
    return (
      <>
        <SessionsSync />
        <HomeSkeleton />
      </>
    );
  }

  const isNewCandidate = isNewCandidatePreview(preview);
  // Signed out (sample data) counts as verified so the screen matches the default design.
  const canBook = candidate?.emailVerified ?? true;
  const next = isNewCandidate ? null : nextSession(upcoming, now, preview, joinOpensMinutes);
  let sessionStatus: 'session' | 'empty' | 'error' = next ? 'session' : 'empty';
  if (hasSessionsError || (isLive && sessionsStatus === 'error')) sessionStatus = 'error';

  return (
    <div className="@container/home flex enter-stagger flex-col gap-4 md:gap-6">
      <SessionsSync />
      {/* Left set-up early (Save & exit): the way back, where they land. */}
      {candidate && !candidate.onboardingCompleted ? (
        <Alert
          tone="info"
          title={t('setupTitle')}
          actions={<AlertAction href={ROUTES.onboarding}>{t('setupAction')}</AlertAction>}
        >
          {t('setupBody')}
        </Alert>
      ) : null}
      <WelcomeBand
        firstName={candidate?.firstName}
        now={now}
        session={next?.timing ?? null}
        upcomingCount={upcoming.length}
        isNewCandidate={isNewCandidate}
        canBook={canBook}
      />

      <div className="flex flex-col gap-4 md:gap-6 @min-[1000px]/home:flex-row @min-[1000px]/home:items-stretch">
        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-6">
          <NextSessionCard
            status={sessionStatus}
            next={next}
            onRetry={() => (isLive && retrySessions ? retrySessions() : setHasSessionsError(false))}
          />
          <PartnersCard partners={samplePartners(preview)} />
        </div>
        {/* Below partners when narrow; the 352px right column when wide, groups filling it. */}
        <div className="flex flex-col gap-4 md:gap-6 @min-[1000px]/home:w-[352px] @min-[1000px]/home:shrink-0">
          {isNewCandidate ? null : <ProfileCard />}
          <StudyGroupsCard groups={sampleGroups(preview)} className="flex-1" />
        </div>
      </div>

      <HomeIntro
        isForced={isIntroPreview(preview)}
        firstName={candidate?.firstName}
        exam={SAMPLE_EXAM.name}
      />
    </div>
  );
}

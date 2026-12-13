'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Alert, AlertAction } from '@/components/ui/alert';
import { ROUTES } from '@/constants/routes';
import { useSessionStore } from '@/stores/session-store';

import { sessionsSource } from '@/features/sessions/api';
import { SessionsSync } from '@/features/sessions/components/sessions-sync';
import { useSessionsToday } from '@/features/sessions/components/use-sessions-today';
import { useBookingRules, useSessionsStore } from '@/features/sessions/lib/sessions-store';

import { useMainExam } from '../hooks/use-home';
import { dateOfClock } from '../hooks/use-home-clock';
import { examLineOf, type ExamLine } from '../lib/home-view';
import {
  daysUntil,
  isIntroPreview,
  isNewCandidatePreview,
  nextSession,
  sampleGroups,
  samplePartners,
  SAMPLE_EXAM,
  SAMPLE_PROFILE,
  SAMPLE_WEEK,
  type HomePreview,
} from '../lib/sample-home';
import { HomeSkeleton } from './home-skeleton';
import { HomeIntro } from './intro/home-intro';
import { LiveGroupsCard, LivePartnersCard, LiveProfileCard, LiveWelcomeBand } from './live-home';
import { NextSessionCard } from './next-session-card';
import { PartnersCard } from './partners-card';
import { ProfileCard } from './profile-card';
import { StudyGroupsCard } from './study-groups-card';
import { WelcomeBand } from './welcome-band';

type HomeDashboardProps = {
  /** A state of the design to review on the sample (`?preview=`); `default` is the real Home. */
  preview?: HomePreview;
};

/** Sample answers: Join and Connect go through at once, nothing is sent. */
const sampleSend = () => Promise.resolve('sent' as const);
const sampleJoin = () => Promise.resolve('joined' as const);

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
 * Data: with an API (or its development mock) every card reads the real thing: sessions
 * from the shared sessions store, the exam from My exams, this week's figures and profile
 * completion from Home, unread conversations from Messages, suggestions from Find partners
 * and open groups from Groups (see `live-home.tsx`). Without one, and for every
 * `?preview=` state, Home shows the built-in sample.
 *
 * Motion: the band and cards rise in one after another the first time the page opens.
 */
export function HomeDashboard({ preview = 'default' }: HomeDashboardProps) {
  const t = useTranslations('Home');
  const candidate = useSessionStore((state) => state.session?.candidate);
  // The same clock and sessions as Calendar and Sessions, moved onto today.
  const now = dateOfClock(useSessionsToday());
  const upcoming = useSessionsStore((state) => state.upcoming);
  const history = useSessionsStore((state) => state.history);
  const requests = useSessionsStore((state) => state.requests);
  const [hasSessionsError, setHasSessionsError] = useState(preview === 'error');
  const sessionsStatus = useSessionsStore((state) => state.status);
  const retrySessions = useSessionsStore((state) => state.retry);
  const { joinOpensMinutes } = useBookingRules();
  // With the API, its loading and error states lead unless `?preview=` asks for one.
  const isLive = sessionsStatus !== 'sample' && preview === 'default';
  // Every card reads real data, except with the built-in sample or a preview.
  const isLiveData = sessionsSource() !== 'sample' && preview === 'default';
  const mainExam = useMainExam(isLiveData);

  if (preview === 'loading' || (isLive && sessionsStatus === 'loading')) {
    return (
      <>
        <SessionsSync />
        <HomeSkeleton />
      </>
    );
  }

  // Live: someone with no sessions of any kind yet. Sample: the new-candidate previews.
  const isNewCandidate = isLiveData
    ? sessionsStatus === 'ready' &&
      upcoming.length === 0 &&
      history.length === 0 &&
      requests.length === 0
    : isNewCandidatePreview(preview);
  // Signed out (sample data) counts as verified so the screen matches the default design.
  const canBook = candidate?.emailVerified ?? true;
  const next =
    isNewCandidate && !isLiveData ? null : nextSession(upcoming, now, preview, joinOpensMinutes);
  let sessionStatus: 'session' | 'empty' | 'error' = next ? 'session' : 'empty';
  if (hasSessionsError || (isLive && sessionsStatus === 'error')) sessionStatus = 'error';

  let exam: ExamLine | null = {
    kind: 'day',
    name: SAMPLE_EXAM.name,
    date: SAMPLE_EXAM.date,
    days: daysUntil(SAMPLE_EXAM.date, now),
  };
  if (isLiveData) exam = mainExam.data ? examLineOf(mainExam.data, now) : null;
  const examName = exam?.name ?? t('yourExam');

  const band = {
    firstName: candidate?.firstName,
    now,
    exam,
    isExamLoading: isLiveData && mainExam.isPending,
    session: next?.timing ?? null,
    isNewCandidate,
    canBook,
  };
  const ready = (value: number) => ({ status: 'ready' as const, value });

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
      {isLiveData ? (
        <LiveWelcomeBand {...band} upcomingCount={upcoming.length} />
      ) : (
        <WelcomeBand
          {...band}
          tiles={{
            sessions: ready(isNewCandidate ? 0 : SAMPLE_WEEK.sessions),
            practice: ready(isNewCandidate ? 0 : SAMPLE_WEEK.practiceMinutes),
            unread: ready(isNewCandidate ? 0 : SAMPLE_WEEK.unreadConversations),
            upcoming: ready(isNewCandidate ? 0 : upcoming.length),
          }}
        />
      )}

      <div className="flex flex-col gap-4 md:gap-6 @min-[1000px]/home:flex-row @min-[1000px]/home:items-stretch">
        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-6">
          <NextSessionCard
            status={sessionStatus}
            next={next}
            onRetry={() => (isLive && retrySessions ? retrySessions() : setHasSessionsError(false))}
          />
          {isLiveData ? (
            <LivePartnersCard examName={examName} />
          ) : (
            <PartnersCard
              state={{ status: 'ready', partners: samplePartners(preview) }}
              examName={examName}
              onSend={sampleSend}
            />
          )}
        </div>
        {/* Below partners when narrow; the 352px right column when wide, groups filling it. */}
        <div className="flex flex-col gap-4 md:gap-6 @min-[1000px]/home:w-[352px] @min-[1000px]/home:shrink-0">
          {isLiveData ? <LiveProfileCard /> : null}
          {!isLiveData && !isNewCandidate ? (
            <ProfileCard state={{ status: 'ready', profile: SAMPLE_PROFILE }} />
          ) : null}
          {isLiveData ? (
            <LiveGroupsCard isNewCandidate={isNewCandidate} className="flex-1" />
          ) : (
            <StudyGroupsCard
              state={{ status: 'ready', groups: sampleGroups(preview) }}
              onJoin={sampleJoin}
              className="flex-1"
            />
          )}
        </div>
      </div>

      <HomeIntro
        isForced={isIntroPreview(preview)}
        firstName={candidate?.firstName}
        exam={examName}
      />
    </div>
  );
}

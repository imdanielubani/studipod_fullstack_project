'use client';

import { useState } from 'react';

import { useSessionStore } from '@/stores/session-store';

import { useHomeClock } from '../hooks/use-home-clock';
import {
  isNewCandidatePreview,
  sampleGroups,
  samplePartners,
  sampleSessionTiming,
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
 * A new candidate's first visit opens the welcome popup and optional tour (`HomeIntro`).
 *
 * Motion: the band and cards rise in one after another the first time the page opens.
 */
export function HomeDashboard({ preview = 'default' }: HomeDashboardProps) {
  const candidate = useSessionStore((state) => state.session?.candidate);
  const now = useHomeClock();
  const [hasSessionsError, setHasSessionsError] = useState(preview === 'error');

  if (preview === 'loading') return <HomeSkeleton />;

  const isNewCandidate = isNewCandidatePreview(preview);
  // Signed out (sample data) counts as verified so the screen matches the default design.
  const canBook = candidate?.emailVerified ?? true;
  const timing = sampleSessionTiming(now, preview);
  let sessionStatus: 'session' | 'empty' | 'error' = 'session';
  if (isNewCandidate) sessionStatus = 'empty';
  if (hasSessionsError) sessionStatus = 'error';

  return (
    <div className="@container/home flex enter-stagger flex-col gap-4 md:gap-6">
      <WelcomeBand
        firstName={candidate?.firstName}
        now={now}
        session={timing}
        isNewCandidate={isNewCandidate}
        canBook={canBook}
      />

      <div className="flex flex-col gap-4 md:gap-6 @min-[1000px]/home:flex-row @min-[1000px]/home:items-stretch">
        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-6">
          <NextSessionCard
            status={sessionStatus}
            timing={timing}
            onRetry={() => setHasSessionsError(false)}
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
        isForced={preview === 'intro'}
        isNewCandidate={isNewCandidate}
        firstName={candidate?.firstName}
        exam={SAMPLE_EXAM.name}
      />
    </div>
  );
}

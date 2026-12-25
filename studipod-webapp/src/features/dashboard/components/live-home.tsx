'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { notify } from '@/components/ui/toast';
import { useHomeGroups, useJoinGroup } from '@/features/groups/hooks/use-groups';
import { useGroupToasts } from '@/features/groups/components/group-bits';
import {
  isAllowanceUsedUp,
  PARTNERS_ERROR_CODES,
  type PartnersOverview,
  type StudyTime,
} from '@/features/matching/api';
import { RequestLimitDialog } from '@/features/matching/components/discover/request-limit-dialog';
import {
  useDiscover,
  usePartnersOverview,
  usePartnersRealtime,
  useSendRequest,
} from '@/features/matching/hooks/use-partners';
import { defaultFilters, discoverQuery } from '@/features/matching/lib/discover-filters';
import { useUnreadQuery } from '@/features/messaging/hooks/use-messages';
import { PhotoDialog } from '@/features/onboarding/components/finish/photo-dialog';
import { isApiError } from '@/lib/api/api-error';

import { homeKeys, useHomeSummary } from '../hooks/use-home';
import {
  groupFromSummary,
  recommendedPartners,
  type HomeGroup,
  type HomePartner,
} from '../lib/home-view';
import { HOME_GROUPS_SHOWN, NEW_CANDIDATE_GROUPS_SHOWN } from '../lib/sample-home';
import { PartnersCard, type ConnectResult, type PartnersState } from './partners-card';
import { ProfileCard, type ProfileState } from './profile-card';
import { StudyGroupsCard, type GroupsState } from './study-groups-card';
import { WelcomeBand, type HomeTiles, type TileValue } from './welcome-band';

/**
 * Home's cards with the real data: each one asks the API that owns it (Home, Messages,
 * Find partners, Groups, onboarding) and shows its own loading, empty and error states.
 * Only rendered when Home isn't showing the sample or a `?preview=` state.
 */

/** Three suggestions, the best matches first, as Discover starts. */
const PARTNERS_SHOWN = 3;
/** Asked for: enough to fill three even if some can't be suggested. */
const PARTNERS_FETCHED = 12;

type QueryLike<T> = {
  data: T | undefined;
  isPending: boolean;
  isError: boolean;
  refetch: () => unknown;
};

/** A query as a tile: loading, failed with Try again, or its figure. */
function tileOf<T>(query: QueryLike<T>, read: (data: T) => number): TileValue {
  if (query.data !== undefined) return { status: 'ready', value: read(query.data) };
  if (query.isError) return { status: 'error', retry: () => void query.refetch() };
  return { status: 'loading' };
}

type LiveWelcomeBandProps = Omit<Parameters<typeof WelcomeBand>[0], 'tiles'> & {
  upcomingCount: number;
};

/** The welcome band with this week's figures from Home and Messages (unread conversations). */
export function LiveWelcomeBand({ upcomingCount, ...props }: LiveWelcomeBandProps) {
  const summary = useHomeSummary();
  const unread = useUnreadQuery();
  const tiles: HomeTiles = {
    sessions: tileOf(summary, (data) => data.sessionsThisWeek),
    practice: tileOf(summary, (data) => data.practiceMinutesThisWeek),
    unread: tileOf(unread, (count) => count),
    upcoming: { status: 'ready', value: upcomingCount },
  };
  return <WelcomeBand {...props} tiles={tiles} />;
}

type RequestProblem = 'alreadyRequested' | 'alreadyConnected' | 'cooldown' | 'gone' | 'unverified';

/** Request errors explained rather than called a failure (the same as Find partners). */
const REQUEST_PROBLEMS: Record<string, RequestProblem> = {
  [PARTNERS_ERROR_CODES.alreadyRequested]: 'alreadyRequested',
  [PARTNERS_ERROR_CODES.alreadyConnected]: 'alreadyConnected',
  [PARTNERS_ERROR_CODES.cooldown]: 'cooldown',
  [PARTNERS_ERROR_CODES.notFound]: 'gone',
  [PARTNERS_ERROR_CODES.emailNotVerified]: 'unverified',
};

function examNameOf(overview: PartnersOverview, examId: string, fallback: string): string {
  return overview.myExams.find((exam) => exam.id === examId)?.name ?? fallback;
}

/**
 * Recommended partners: Discover as it opens (all of the candidate's exams, nothing
 * filtered) asked for suggestions (`recommended`): people at or above the admin minimum
 * score first, the best of the rest filling the card when fewer reach it, never partners or
 * people whose request waits in Requests. A few more than shown are asked for, so an older
 * API that still returns those leaves enough to fill three. Each card names the exam it
 * matched on. Connect sends a real request; the weekly limit opens the same popup as Find
 * partners, and other refusals say why in a toast. New requests and acceptances refresh it.
 */
export function LivePartnersCard({ examName }: { examName: string }) {
  const t = useTranslations('Partners');
  usePartnersRealtime();
  const overview = usePartnersOverview();
  const sendRequest = useSendRequest();
  const [isLimitOpen, setIsLimitOpen] = useState(false);
  const data = overview.data;
  const hasExams = (data?.myExams.length ?? 0) > 0;
  const query =
    data && hasExams
      ? { ...discoverQuery(defaultFilters(), '', 'best', PARTNERS_FETCHED), recommended: true }
      : null;
  const discover = useDiscover(query);

  let state: PartnersState = { status: 'loading' };
  if (overview.isError && !data) state = { status: 'error', retry: () => void overview.refetch() };
  else if (data && !hasExams) state = { status: 'ready', partners: [] };
  else if (discover.isError && !discover.data) {
    state = { status: 'error', retry: () => void discover.refetch() };
  } else if (data && discover.data) {
    const cards = discover.data.pages.flatMap((page) => page.items);
    state = {
      status: 'ready',
      partners: recommendedPartners(cards, PARTNERS_SHOWN, (card) =>
        examNameOf(data, card.examId, examName),
      ),
    };
  }

  const explain = (partner: HomePartner, error: unknown) => {
    const code = isApiError(error) ? error.code : '';
    if (code === PARTNERS_ERROR_CODES.limitReached) {
      setIsLimitOpen(true);
      return;
    }
    const problem = REQUEST_PROBLEMS[code];
    if (!problem) {
      const isOffline = isApiError(error) && error.isNetworkError;
      notify.error({
        id: 'home-connect',
        title: t('failed.title'),
        description: isOffline ? t('failed.offline') : t('failed.body'),
        dismissLabel: t('toastDismiss'),
      });
      return;
    }
    notify.info({
      id: 'home-connect',
      title: t(`connect.${problem}Title`, { name: partner.name }),
      description: t(`connect.${problem}Body`, { firstName: partner.firstName }),
      dismissLabel: t('toastDismiss'),
    });
  };

  const send = async (
    partner: HomePartner,
    message: string,
    times: StudyTime[],
  ): Promise<ConnectResult> => {
    try {
      await sendRequest.mutateAsync({
        recipientId: partner.id,
        examId: partner.examId,
        ...(message ? { note: message } : {}),
        ...(times.length > 0 ? { suggestedTimes: times } : {}),
      });
      return 'sent';
    } catch (error) {
      explain(partner, error);
      return 'failed';
    }
  };

  const allowance = data?.allowance;
  const canConnect = () => {
    if (isAllowanceUsedUp(allowance)) {
      setIsLimitOpen(true);
      return false;
    }
    return true;
  };

  return (
    <>
      <PartnersCard
        state={state}
        examName={examName}
        maxNoteLength={data?.rules.noteMaxLength}
        canConnect={canConnect}
        onSend={send}
        suggestsTimes
      />
      {allowance ? (
        <RequestLimitDialog
          open={isLimitOpen}
          allowance={allowance}
          onClose={() => setIsLimitOpen(false)}
        />
      ) : null}
    </>
  );
}

/** Profile completion from Home; Add photo opens the same upload as setup complete. */
export function LiveProfileCard() {
  const queryClient = useQueryClient();
  const summary = useHomeSummary();
  // A new key per opening, so every photo dialog starts empty.
  const [photoSession, setPhotoSession] = useState(0);
  const [isPhotoOpen, setIsPhotoOpen] = useState(false);

  let state: ProfileState = { status: 'loading' };
  if (summary.data) state = { status: 'ready', profile: summary.data.profile };
  else if (summary.isError) state = { status: 'error', retry: () => void summary.refetch() };

  return (
    <>
      <ProfileCard
        state={state}
        onAddPhoto={() => {
          setPhotoSession((session) => session + 1);
          setIsPhotoOpen(true);
        }}
      />
      {photoSession > 0 ? (
        <PhotoDialog
          key={photoSession}
          open={isPhotoOpen}
          onClose={() => {
            setIsPhotoOpen(false);
            void queryClient.invalidateQueries({ queryKey: homeKeys.summary });
          }}
        />
      ) : null}
    </>
  );
}

/**
 * Study groups for the candidate's exams: Discover with their own groups first
 * (`includeJoined`), so a group joined here stays listed as Open, after a reload too.
 */
export function LiveGroupsCard({
  isNewCandidate,
  className,
}: {
  isNewCandidate: boolean;
  className?: string;
}) {
  const t = useTranslations('Groups');
  const discover = useHomeGroups();
  const join = useJoinGroup();
  const toasts = useGroupToasts();
  const shown = isNewCandidate ? NEW_CANDIDATE_GROUPS_SHOWN : HOME_GROUPS_SHOWN;

  let state: GroupsState = { status: 'loading' };
  if (discover.data) {
    const items = discover.data.items.slice(0, shown);
    state = { status: 'ready', groups: items.map(groupFromSummary) };
  } else if (discover.isError) {
    state = { status: 'error', retry: () => void discover.refetch() };
  }

  const joinGroup = async (group: HomeGroup): Promise<'joined' | 'failed'> => {
    try {
      await join.mutateAsync(group.id);
      toasts.success(
        'joined',
        t('discover.joinedTitle', { name: group.name }),
        t('discover.joinedBody'),
      );
      return 'joined';
    } catch (error) {
      toasts.failed('joined', error);
      return 'failed';
    }
  };

  return <StudyGroupsCard state={state} onJoin={joinGroup} className={className} />;
}

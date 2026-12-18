'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';

import { notify } from '@/components/ui/toast';
import { newSessionHref, SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { useLiveMessages } from '@/features/messaging/hooks/use-live-messages';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';
import { replaceUrlInPlace } from '@/hooks/use-route-search-params';

import {
  PARTNERS_ERROR_CODES,
  type CandidateProfile,
  type Partner,
  type ReceivedRequest,
  type SentRequest,
  type StudyTime,
} from '../api/contract';
import {
  useAcceptRequest,
  useBlockUser,
  useCandidateProfile,
  useDeclineRequest,
  usePartnerRequests,
  usePartnersList,
  usePartnersOverview,
  usePartnersRealtime,
  useRemovePartner,
  useReportUser,
  useSendRequest,
  useWithdrawRequest,
} from '../hooks/use-partners';
import type { PartnersTab } from '../lib/partners-routes';
import { ConnectDialog, type ConnectTarget } from './discover/connect-dialog';
import { DiscoverError, PartnersSkeleton } from './discover/discover-states';
import { DiscoverView } from './discover/discover-view';
import { RequestLimitDialog } from './discover/request-limit-dialog';
import type { PartnerAction } from './my-partners/partner-actions-menu';
import {
  BlockPartnerDialog,
  RemovePartnerDialog,
  ReportPartnerDialog,
  type PartnerTarget,
} from './my-partners/partner-dialogs';
import { MyPartnersView } from './my-partners/my-partners-view';
import { SCROLL_AREA } from './partner-bits';
import { PartnerListSkeleton, PartnersPanelError } from './partner-states';
import { PartnersTabs } from './partners-tabs';
import { ProfileDialog } from './profile/profile-dialog';
import { RequestsView, type ReceivedAction, type SentAction } from './requests/requests-view';

type FindPartnersProps = {
  initialTab: PartnersTab;
};

/**
 * A confirming popup from a ⋯ menu: on a partner (My partners) or a request (Requests, where
 * `returnTo` is the request whose ⋯ gets the focus back).
 */
type PartnerDialog = {
  kind: 'remove' | 'block' | 'report';
  partner: PartnerTarget;
  from: 'partners' | 'requests';
} | null;

type RequestProblem = 'alreadyRequested' | 'alreadyConnected' | 'cooldown' | 'gone' | 'unverified';

/** Request errors that are explained rather than called a failure. */
const REQUEST_PROBLEMS: Record<string, RequestProblem> = {
  [PARTNERS_ERROR_CODES.alreadyRequested]: 'alreadyRequested',
  [PARTNERS_ERROR_CODES.alreadyConnected]: 'alreadyConnected',
  [PARTNERS_ERROR_CODES.cooldown]: 'cooldown',
  [PARTNERS_ERROR_CODES.notFound]: 'gone',
  [PARTNERS_ERROR_CODES.emailNotVerified]: 'unverified',
};

/**
 * Find partners (design 4 "Find Partners & Matching"): Discover, My partners and Requests
 * in tabs (the tab lives in the URL). Connecting, the profile and the partner actions are
 * centred popups on every screen, each confirmed with a toast. Lists change at once and
 * are put back if the server says no.
 */
export function FindPartners({ initialTab }: FindPartnersProps) {
  const t = useTranslations('Partners');
  const tm = useTranslations('Messages');
  const router = useRouter();
  const live = useLiveMessages();
  const baseId = useId();

  usePartnersRealtime();
  const overview = usePartnersOverview();
  const partnersQuery = usePartnersList();
  const requestsQuery = usePartnerRequests();
  const sendRequest = useSendRequest();
  const acceptRequest = useAcceptRequest();
  const declineRequest = useDeclineRequest();
  const withdrawRequest = useWithdrawRequest();
  const removePartner = useRemovePartner();
  const blockUser = useBlockUser();
  const reportUser = useReportUser();

  const [tab, setTab] = useState(initialTab);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState<{
    target: ConnectTarget;
    examName: string;
  } | null>(null);
  const [isLimitOpen, setIsLimitOpen] = useState(false);
  const [dialog, setDialog] = useState<PartnerDialog>(null);
  const profile = useCandidateProfile(profileId);
  // The card or row a popup was opened from; its button may be replaced or gone by close.
  const returnToRef = useRef<string | null>(null);
  // Which tab that row is on: My partners' rows go by person, Requests' by request.
  const returnFromRef = useRef<'partners' | 'requests'>('partners');

  const idFor = (value: PartnersTab) => ({
    tab: `${baseId}-tab-${value}`,
    panel: `${baseId}-panel-${value}`,
  });

  const toast = (id: string, title: string, description: string) =>
    notify.success({ id, title, description, dismissLabel: t('toastDismiss') });

  /** Something went wrong after a list changed: it is back as it was; say so. */
  const failed = (id: string, error: unknown) => {
    const isOffline = isApiError(error) && error.isNetworkError;
    notify.error({
      id,
      title: t('failed.title'),
      description: isOffline ? t('failed.offline') : t('failed.body'),
      dismissLabel: t('toastDismiss'),
    });
  };

  const changeTab = (next: PartnersTab) => {
    setTab(next);
    const search = next === 'discover' ? '' : `?tab=${next}`;
    replaceUrlInPlace(`${SHELL_ROUTES.partners}${search}`);
  };

  const focusTab = (value: PartnersTab) =>
    requestAnimationFrame(() => document.getElementById(idFor(value).tab)?.focus());

  const openRequests = () => {
    setProfileId(null);
    changeTab('requests');
    focusTab('requests');
  };

  const allowance = overview.data?.allowance;

  const startConnect = (target: ConnectTarget, examName: string) => {
    setProfileId(null);
    if (allowance && allowance.used >= allowance.limit) {
      setIsLimitOpen(true);
      return;
    }
    returnToRef.current = target.id;
    setConnecting({ target, examName });
  };

  const requestProblem = (target: ConnectTarget, error: unknown) => {
    const code = isApiError(error) ? error.code : '';
    if (code === PARTNERS_ERROR_CODES.limitReached) {
      setIsLimitOpen(true);
      return;
    }
    const problem = REQUEST_PROBLEMS[code];
    if (!problem) {
      failed('partners-request', error);
      return;
    }
    notify.info({
      id: 'partners-request',
      title: t(`connect.${problem}Title`, { name: target.name }),
      description: t(`connect.${problem}Body`, { firstName: target.firstName }),
      dismissLabel: t('toastDismiss'),
    });
  };

  const send = (target: ConnectTarget, note: string, times: StudyTime[]) => {
    sendRequest.mutate(
      {
        recipientId: target.id,
        examId: target.examId,
        ...(note ? { note } : {}),
        // Left out when none are picked, as older clients send it.
        ...(times.length > 0 ? { suggestedTimes: times } : {}),
      },
      {
        onSuccess: () => {
          setConnecting(null);
          toast(
            'partners-request',
            t('connect.sentTitle'),
            t('connect.sentBody', { name: target.name }),
          );
        },
        onError: (error) => {
          setConnecting(null);
          requestProblem(target, error);
        },
      },
    );
  };

  const withdraw = (request: SentRequest) => {
    focusTab('requests');
    withdrawRequest.mutate(
      { id: request.id, candidateId: request.candidate.id },
      {
        onSuccess: () =>
          toast(
            'partners-withdrawn',
            t('requests.withdrawnTitle'),
            t('requests.withdrawnBody', { name: request.candidate.name }),
          ),
        onError: (error) => failed('partners-withdrawn', error),
      },
    );
  };

  const accept = (request: ReceivedRequest) => {
    acceptRequest.mutate(request.id, {
      onSuccess: () =>
        toast(
          'partners-accepted',
          t('requests.acceptedTitle', { name: request.candidate.name }),
          t('requests.acceptedBody'),
        ),
      onError: (error) => failed('partners-accepted', error),
    });
    focusTab('requests');
  };

  const decline = (request: ReceivedRequest) => {
    declineRequest.mutate(request.id, {
      onSuccess: () =>
        toast(
          'partners-declined',
          t('requests.declinedTitle'),
          t('requests.declinedBody', { name: request.candidate.name }),
        ),
      onError: (error) => failed('partners-declined', error),
    });
    focusTab('requests');
  };

  /** Opens your conversation with this partner, starting it if there's none yet. */
  const openConversation = async (partner: Partner) => {
    try {
      const conversationId = await live.start(partner.id);
      router.push(`${SHELL_ROUTES.messages}/${conversationId}` as Route);
    } catch {
      notify.error({
        id: 'partners-message',
        title: tm('toasts.startFailedTitle'),
        description: tm('toasts.startFailedBody'),
        dismissLabel: tm('toastDismiss'),
      });
    }
  };

  const onPartnerAction = (partner: Partner, action: PartnerAction) => {
    if (action === 'viewProfile') setProfileId(partner.id);
    // Booking starts with this partner already invited.
    if (action === 'schedule') router.push(newSessionHref(partner.id));
    if (action === 'message') void openConversation(partner);
    if (action === 'remove' || action === 'block' || action === 'report') {
      returnToRef.current = partner.id;
      returnFromRef.current = 'partners';
      setDialog({ kind: action, partner, from: 'partners' });
    }
  };

  /** A received request's ⋯ menu: the same answers as before, and block or report. */
  const onReceivedAction = (request: ReceivedRequest, action: ReceivedAction) => {
    if (action === 'accept') accept(request);
    if (action === 'decline') decline(request);
    if (action === 'viewProfile') setProfileId(request.candidate.id);
    if (action === 'block' || action === 'report') {
      returnToRef.current = request.id;
      returnFromRef.current = 'requests';
      setDialog({ kind: action, partner: request.candidate, from: 'requests' });
    }
  };

  const onSentAction = (request: SentRequest, action: SentAction) => {
    if (action === 'viewProfile') setProfileId(request.candidate.id);
    if (action === 'withdraw') withdraw(request);
  };

  /** After a partner or request popup: back to its ⋯ button, or the tab if the row is gone. */
  const restorePartnerFocus = () => {
    const id = returnToRef.current;
    const from = returnFromRef.current;
    const selector =
      from === 'requests'
        ? `[data-request-actions="${id}"]`
        : `[data-partner="${id}"] [data-partner-actions]`;
    const actions = id ? document.querySelector<HTMLElement>(selector) : null;
    if (actions) actions.focus();
    else focusTab(from);
  };

  const closeDialog = () => setDialog(null);
  const dialogPartner = (kind: NonNullable<PartnerDialog>['kind']) =>
    dialog?.kind === kind ? dialog.partner : null;

  if (overview.isPending) return <PartnersSkeleton />;
  if (overview.isError) {
    const reference = isApiError(overview.error) ? (overview.error.requestId ?? '') : '';
    return (
      <div data-fill-height className="flex flex-col gap-4 md:min-h-0 md:flex-1 md:gap-6">
        <h1 className="text-h1 font-bold text-fg max-md:sr-only">{t('title')}</h1>
        <DiscoverError
          onRetry={() => void overview.refetch()}
          isRetrying={overview.isFetching}
          reference={reference.slice(0, 8).toUpperCase()}
        />
      </div>
    );
  }

  const { rules } = overview.data;
  const partners = partnersQuery.data;
  const requests = requestsQuery.data;
  const counts = {
    partners: partners?.length ?? overview.data.counts.partners,
    requests: requests?.received.length ?? overview.data.counts.received,
  };
  const examNameOf = (examId: string) =>
    overview.data.myExams.find((exam) => exam.id === examId)?.name ?? '';

  const panel = (() => {
    if (tab === 'partners') {
      if (partnersQuery.isError) {
        return (
          <PartnersPanelError
            onRetry={() => void partnersQuery.refetch()}
            isRetrying={partnersQuery.isFetching}
          />
        );
      }
      if (!partners) return <PartnerListSkeleton />;
      return (
        <MyPartnersView
          partners={partners}
          onAction={onPartnerAction}
          onDiscover={() => {
            changeTab('discover');
            focusTab('discover');
          }}
        />
      );
    }
    if (tab === 'requests') {
      if (requestsQuery.isError) {
        return (
          <PartnersPanelError
            onRetry={() => void requestsQuery.refetch()}
            isRetrying={requestsQuery.isFetching}
          />
        );
      }
      if (!requests) return <PartnerListSkeleton />;
      return (
        <RequestsView
          received={requests.received}
          sent={requests.sent}
          expiryDays={rules.requestExpiryDays}
          onReceivedAction={onReceivedAction}
          onSentAction={onSentAction}
        />
      );
    }
    return (
      <DiscoverView
        overview={overview.data}
        onOpenProfile={(candidate) => setProfileId(candidate.id)}
        onConnect={startConnect}
        onRespond={openRequests}
      />
    );
  })();

  const profileStatus = profile.isError ? 'error' : profile.data ? 'ready' : 'loading';

  return (
    // Tablet and desktop: fills the page area, which then never scrolls. The title, tabs,
    // search and filters stay still; only the list inside the tab scrolls.
    <div data-fill-height className="flex flex-col gap-4 md:min-h-0 md:flex-1 md:gap-6">
      <header className="hidden shrink-0 flex-col gap-1.5 md:flex">
        <h1 className="text-h1 font-bold text-fg">{t('title')}</h1>
        <p className="text-body-md text-fg-secondary">{t('subtitle')}</p>
      </header>
      <h1 className="sr-only md:hidden">{t('title')}</h1>

      {/*
        Phones: pinned under the fixed top bar (Discover adds its search below), so only the
        list scrolls.
      */}
      <div className="sticky top-14 z-20 -mx-4 -mt-4 -mb-3 bg-canvas px-4 pt-4 pb-3 md:static md:m-0 md:shrink-0 md:bg-transparent md:p-0">
        <PartnersTabs value={tab} counts={counts} onChange={changeTab} idFor={idFor} />
      </div>

      <div
        key={tab}
        id={idFor(tab).panel}
        role="tabpanel"
        aria-labelledby={idFor(tab).tab}
        className={cn(
          'animate-fade-in md:flex md:min-h-0 md:flex-1 md:flex-col',
          // Discover scrolls its own list; the other tabs scroll as a whole.
          tab !== 'discover' && SCROLL_AREA,
        )}
      >
        {panel}
      </div>

      <ProfileDialog
        open={profileId !== null}
        profile={profile.data}
        status={profileStatus}
        onRetry={() => void profile.refetch()}
        onClose={() => setProfileId(null)}
        // The profile's exam is theirs; the request is about yours (`examName`).
        onConnect={(shown: CandidateProfile) => startConnect(shown, shown.examName)}
        onRespond={openRequests}
      />
      <ConnectDialog
        candidate={connecting?.target ?? null}
        examName={connecting ? connecting.examName || examNameOf(connecting.target.examId) : ''}
        noteMaxLength={rules.noteMaxLength}
        expiryDays={rules.requestExpiryDays}
        isSending={sendRequest.isPending}
        onCancel={() => setConnecting(null)}
        onSend={send}
        onClosed={() => {
          const id = returnToRef.current;
          if (id) document.querySelector<HTMLElement>(`[data-candidate-connect="${id}"]`)?.focus();
        }}
      />
      {allowance ? (
        <RequestLimitDialog
          open={isLimitOpen}
          allowance={allowance}
          onClose={() => setIsLimitOpen(false)}
        />
      ) : null}
      <RemovePartnerDialog
        partner={dialogPartner('remove')}
        onCancel={closeDialog}
        onConfirm={(partner) => {
          closeDialog();
          removePartner.mutate(partner.id, {
            onSuccess: () =>
              toast(
                'partners-removed',
                t('remove.doneTitle', { name: partner.name }),
                t('remove.doneBody'),
              ),
            onError: (error) => failed('partners-removed', error),
          });
        }}
        onClosed={restorePartnerFocus}
      />
      <BlockPartnerDialog
        partner={dialogPartner('block')}
        onCancel={closeDialog}
        onConfirm={(partner) => {
          closeDialog();
          blockUser.mutate(
            { userId: partner.id, source: dialog?.from === 'requests' ? 'requests' : 'partners' },
            {
              onSuccess: () =>
                toast(
                  'partners-blocked',
                  t('block.doneTitle', { name: partner.name }),
                  t('block.doneBody'),
                ),
              onError: (error) => failed('partners-blocked', error),
            },
          );
        }}
        onClosed={restorePartnerFocus}
      />
      <ReportPartnerDialog
        partner={dialogPartner('report')}
        onCancel={closeDialog}
        onSend={(partner, report) => {
          closeDialog();
          reportUser.mutate(
            {
              userId: partner.id,
              reason: report.reason,
              ...(report.details ? { details: report.details } : {}),
              alsoBlock: report.alsoBlock,
            },
            {
              onSuccess: () =>
                toast(
                  'partners-reported',
                  t('report.doneTitle'),
                  t('report.doneBody', { name: partner.name }),
                ),
              onError: (error) => failed('partners-reported', error),
            },
          );
        }}
        onClosed={restorePartnerFocus}
      />
    </div>
  );
}

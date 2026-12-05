'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';

import { notify } from '@/components/ui/toast';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import {
  DEFAULT_FILTERS,
  findCandidate,
  findProfile,
  partnerFromRequest,
  SAMPLE_PARTNERS,
  SAMPLE_REQUESTS,
  WEEKLY_REQUEST_LIMIT,
  type Candidate,
  type DiscoverFilters,
  type Partner,
  type PartnerRequest,
  type PartnersPreview,
  type PartnersTab,
} from '../lib/sample-partners';
import { type ConnectState } from './discover/candidate-card';
import { ConnectDialog } from './discover/connect-dialog';
import { DiscoverView } from './discover/discover-view';
import { RequestLimitDialog } from './discover/request-limit-dialog';
import { SCROLL_AREA } from './partner-bits';
import type { PartnerAction } from './my-partners/partner-actions-menu';
import {
  BlockPartnerDialog,
  RemovePartnerDialog,
  ReportPartnerDialog,
} from './my-partners/partner-dialogs';
import { MyPartnersView } from './my-partners/my-partners-view';
import { PartnersTabs } from './partners-tabs';
import { ProfileDialog, type ProfileRelation } from './profile/profile-dialog';
import { RequestsView } from './requests/requests-view';

type FindPartnersProps = {
  preview: PartnersPreview;
  initialTab: PartnersTab;
};

/** The "no results" preview: a level no Final FRCA candidate in the UK has. */
const EMPTY_PREVIEW_FILTERS: DiscoverFilters = { ...DEFAULT_FILTERS, education: ['doctorate'] };

type PartnerDialog = { kind: 'remove' | 'block' | 'report'; partner: Partner } | null;

/**
 * Find partners (design 4 "Find Partners & Matching"): Discover, My partners and Requests
 * in tabs (the tab lives in the URL). Connecting, the profile and the partner actions are
 * centred popups on every screen, each confirmed with a toast.
 * UI only, on sample data: nothing is sent anywhere.
 */
export function FindPartners({ preview, initialTab }: FindPartnersProps) {
  const t = useTranslations('Partners');
  const router = useRouter();
  const baseId = useId();
  const hasNoPartners = preview === 'no-partners';

  const [tab, setTab] = useState(initialTab);
  const [partners, setPartners] = useState<readonly Partner[]>(
    hasNoPartners ? [] : SAMPLE_PARTNERS,
  );
  const [received, setReceived] = useState<readonly PartnerRequest[]>(
    hasNoPartners ? [] : SAMPLE_REQUESTS,
  );
  const [sentIds, setSentIds] = useState<readonly string[]>([]);
  const [requestsUsed, setRequestsUsed] = useState(preview === 'limit' ? WEEKLY_REQUEST_LIMIT : 0);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState<Candidate | null>(null);
  const [isLimitOpen, setIsLimitOpen] = useState(false);
  const [dialog, setDialog] = useState<PartnerDialog>(null);
  // The card or row a popup was opened from; its button may be replaced or gone by close.
  const returnToRef = useRef<string | null>(null);

  const idFor = (value: PartnersTab) => ({
    tab: `${baseId}-tab-${value}`,
    panel: `${baseId}-panel-${value}`,
  });

  const toast = (id: string, title: string, description: string) =>
    notify.success({ id, title, description, dismissLabel: t('toastDismiss') });

  const changeTab = (next: PartnersTab) => {
    setTab(next);
    const search = next === 'discover' ? '' : `?tab=${next}`;
    window.history.replaceState(null, '', `${SHELL_ROUTES.partners}${search}`);
  };

  const focusTab = (value: PartnersTab) =>
    requestAnimationFrame(() => document.getElementById(idFor(value).tab)?.focus());

  const partnerByProfile = (id: string) => partners.find((entry) => entry.profileId === id);

  const connectStateOf = (id: string): ConnectState => {
    if (partnerByProfile(id)) return 'connected';
    return sentIds.includes(id) ? 'requested' : 'none';
  };

  const relationOf = (id: string): ProfileRelation => {
    const partner = partnerByProfile(id);
    if (partner) {
      return { kind: 'connected', since: partner.since, sessions: partner.sessions };
    }
    return sentIds.includes(id) ? { kind: 'requested' } : { kind: 'none' };
  };

  const startConnect = (candidate: Candidate) => {
    setProfileId(null);
    if (requestsUsed >= WEEKLY_REQUEST_LIMIT) {
      setIsLimitOpen(true);
      return;
    }
    returnToRef.current = candidate.id;
    setConnecting(candidate);
  };

  const sendRequest = (candidate: Candidate) => {
    setConnecting(null);
    setSentIds((ids) => [...ids, candidate.id]);
    setRequestsUsed((used) => used + 1);
    toast(
      'partners-request',
      t('connect.sentTitle'),
      t('connect.sentBody', { name: candidate.name }),
    );
  };

  const withdraw = (candidate: Candidate) => {
    setSentIds((ids) => ids.filter((id) => id !== candidate.id));
    setRequestsUsed((used) => Math.max(0, used - 1));
    toast(
      'partners-withdrawn',
      t('requests.withdrawnTitle'),
      t('requests.withdrawnBody', { name: candidate.name }),
    );
  };

  const accept = (request: PartnerRequest) => {
    setReceived((list) => list.filter((entry) => entry.id !== request.id));
    setPartners((list) => [partnerFromRequest(request), ...list]);
    toast(
      'partners-accepted',
      t('requests.acceptedTitle', { name: request.name }),
      t('requests.acceptedBody'),
    );
    focusTab('requests');
  };

  const decline = (request: PartnerRequest) => {
    setReceived((list) => list.filter((entry) => entry.id !== request.id));
    toast(
      'partners-declined',
      t('requests.declinedTitle'),
      t('requests.declinedBody', { name: request.name }),
    );
    focusTab('requests');
  };

  const dropPartner = (partner: Partner) =>
    setPartners((list) => list.filter((entry) => entry.id !== partner.id));

  const onPartnerAction = (partner: Partner, action: PartnerAction) => {
    if (action === 'viewProfile') setProfileId(partner.profileId);
    if (action === 'schedule') router.push(SHELL_ROUTES.sessions);
    if (action === 'message') router.push(SHELL_ROUTES.messages);
    if (action === 'remove' || action === 'block' || action === 'report') {
      returnToRef.current = partner.id;
      setDialog({ kind: action, partner });
    }
  };

  /** After a partner popup: back to their ⋯ button, or to the tab if the row is gone. */
  const restorePartnerFocus = () => {
    const id = returnToRef.current;
    const actions = id
      ? document.querySelector<HTMLElement>(`[data-partner="${id}"] [data-partner-actions]`)
      : null;
    if (actions) actions.focus();
    else focusTab('partners');
  };

  const closeDialog = () => setDialog(null);
  const dialogPartner = (kind: NonNullable<PartnerDialog>['kind']) =>
    dialog?.kind === kind ? dialog.partner : null;

  const sentCandidates = sentIds
    .map((id) => findCandidate(id))
    .filter((entry): entry is Candidate => entry !== undefined);

  const profile = profileId ? (findProfile(profileId) ?? null) : null;

  const panel = (() => {
    if (tab === 'partners') {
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
      return (
        <RequestsView
          received={received}
          sent={sentCandidates}
          onAccept={accept}
          onDecline={decline}
          onViewProfile={setProfileId}
          onWithdraw={withdraw}
        />
      );
    }
    return (
      <DiscoverView
        initialStatus={preview === 'loading' || preview === 'error' ? preview : 'ready'}
        initialFilters={preview === 'empty' ? EMPTY_PREVIEW_FILTERS : DEFAULT_FILTERS}
        isEmailVerified={preview !== 'unverified'}
        connectStateOf={connectStateOf}
        onOpenProfile={(candidate) => setProfileId(candidate.id)}
        onConnect={startConnect}
      />
    );
  })();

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
        <PartnersTabs
          value={tab}
          counts={{ partners: partners.length, requests: received.length }}
          onChange={changeTab}
          idFor={idFor}
        />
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
        profile={profile}
        relation={profile ? relationOf(profile.id) : { kind: 'none' }}
        onClose={() => setProfileId(null)}
        onConnect={startConnect}
      />
      <ConnectDialog
        candidate={connecting}
        onCancel={() => setConnecting(null)}
        onSend={sendRequest}
        onClosed={() => {
          const id = returnToRef.current;
          if (id) document.querySelector<HTMLElement>(`[data-candidate-connect="${id}"]`)?.focus();
        }}
      />
      <RequestLimitDialog
        open={isLimitOpen}
        used={requestsUsed}
        onClose={() => setIsLimitOpen(false)}
      />
      <RemovePartnerDialog
        partner={dialogPartner('remove')}
        onCancel={closeDialog}
        onConfirm={(partner) => {
          closeDialog();
          dropPartner(partner);
          toast(
            'partners-removed',
            t('remove.doneTitle', { name: partner.name }),
            t('remove.doneBody'),
          );
        }}
        onClosed={restorePartnerFocus}
      />
      <BlockPartnerDialog
        partner={dialogPartner('block')}
        onCancel={closeDialog}
        onConfirm={(partner) => {
          closeDialog();
          dropPartner(partner);
          toast(
            'partners-blocked',
            t('block.doneTitle', { name: partner.name }),
            t('block.doneBody'),
          );
        }}
        onClosed={restorePartnerFocus}
      />
      <ReportPartnerDialog
        partner={dialogPartner('report')}
        onCancel={closeDialog}
        onSend={(partner, report) => {
          closeDialog();
          if (report.alsoBlock) dropPartner(partner);
          toast(
            'partners-reported',
            t('report.doneTitle'),
            t('report.doneBody', { name: partner.name }),
          );
        }}
        onClosed={restorePartnerFocus}
      />
    </div>
  );
}

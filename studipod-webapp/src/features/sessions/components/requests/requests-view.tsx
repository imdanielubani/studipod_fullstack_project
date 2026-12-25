'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState, type Ref } from 'react';

import { notify } from '@/components/ui/toast';
import { formatClock } from '@/lib/utilities/clock';

import {
  personOf,
  type IncomingRequest,
  type TimeSlot,
  type UpcomingSession,
} from '../../lib/sample-sessions';
import { sentRequestsOf, useBookingRules, useSessionsStore } from '../../lib/sessions-store';
import {
  AcceptRequestDialog,
  DeclineRequestDialog,
  WithdrawRequestDialog,
} from './request-dialogs';
import {
  IncomingRequestItem,
  RequestSection,
  SentRequestItem,
  type RequestAction,
} from './request-items';
import { SessionsStateCard } from '../sessions-states';
import { SuggestTimeDialog } from './suggest-time-dialog';
import { showDates } from '../../lib/session-dates';

type OpenDialog =
  | { kind: RequestAction; request: IncomingRequest }
  | { kind: 'withdraw'; session: UpcomingSession }
  | null;

/**
 * Requests (design "Sessions, requests"): requests waiting for your answer, the ones you sent
 * that are still open, and the expiry footnote. Each action asks first in a popup (a bottom
 * sheet on phones) and ends with a toast. Everything stays in this visit's sessions store.
 */
export function RequestsView() {
  const t = useTranslations('Sessions.requests');
  const tShared = useTranslations('Sessions');
  const rules = useBookingRules();
  const requests = useSessionsStore((state) => state.requests);
  const upcoming = useSessionsStore((state) => state.upcoming);
  const acceptRequest = useSessionsStore((state) => state.acceptRequest);
  const declineRequest = useSessionsStore((state) => state.declineRequest);
  const suggestTime = useSessionsStore((state) => state.suggestTime);
  const withdrawRequest = useSessionsStore((state) => state.withdrawRequest);
  const sent = sentRequestsOf(upcoming);

  const [open, setOpen] = useState<OpenDialog>(null);
  const receivedHeadingRef = useRef<HTMLHeadingElement>(null);
  const sentHeadingRef = useRef<HTMLHeadingElement>(null);
  const emptyHeadingRef = useRef<HTMLHeadingElement>(null);
  const close = () => setOpen(null);
  const dismissLabel = tShared('toasts.dismiss');

  // The row that opened the popup may be gone: land on its section's heading instead.
  const focusSection = (section: 'received' | 'sent') => {
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    const heading = section === 'received' ? receivedHeadingRef : sentHeadingRef;
    (heading.current ?? emptyHeadingRef.current)?.focus();
  };

  const accept = (request: IncomingRequest) => {
    const partner = personOf(request.partnerId);
    acceptRequest(request.id);
    close();
    notify.success({
      id: 'sessions-request-accepted',
      title: t('toasts.acceptedTitle'),
      description: t('toasts.acceptedBody', {
        subject: request.subject,
        name: partner.name,
        date: showDates(request.date),
        start: formatClock(request.start),
      }),
      dismissLabel,
    });
  };

  const decline = (request: IncomingRequest) => {
    declineRequest(request.id);
    close();
    notify.success({
      id: 'sessions-request-declined',
      title: t('toasts.declinedTitle'),
      description: t('toasts.declinedBody', { name: personOf(request.partnerId).name }),
      dismissLabel,
    });
  };

  const suggest = (request: IncomingRequest, slot: TimeSlot) => {
    suggestTime(request.id, slot);
    close();
    notify.success({
      id: 'sessions-request-suggested',
      title: t('toasts.suggestedTitle'),
      description: t('toasts.suggestedBody', {
        name: personOf(request.partnerId).name,
        date: showDates(slot.date),
        start: formatClock(slot.start),
      }),
      dismissLabel,
    });
  };

  const withdraw = (session: UpcomingSession) => {
    withdrawRequest(session.id);
    close();
    notify.success({
      id: 'sessions-request-withdrawn',
      title: t('toasts.withdrawnTitle'),
      description: t('toasts.withdrawnBody', { name: personOf(session.partnerId).name }),
      dismissLabel,
    });
  };

  const requestFor = (kind: RequestAction) =>
    open && open.kind === kind && 'request' in open ? open.request : null;

  return (
    <div className="flex flex-1 flex-col gap-4 md:gap-6">
      {requests.length === 0 && sent.length === 0 ? (
        <RequestsEmpty headingRef={emptyHeadingRef} />
      ) : (
        <>
          <RequestSection
            title={t('received.title')}
            count={requests.length}
            tone="brand"
            headingRef={receivedHeadingRef}
            emptyText={t('received.none')}
          >
            {requests.map((request) => (
              <IncomingRequestItem
                key={request.id}
                request={request}
                onAction={(entry, kind) => setOpen({ kind, request: entry })}
              />
            ))}
          </RequestSection>
          <RequestSection
            title={t('sent.title')}
            count={sent.length}
            tone="neutral"
            headingRef={sentHeadingRef}
            emptyText={t('sent.none')}
          >
            {sent.map((session) => (
              <SentRequestItem
                key={session.id}
                session={session}
                onWithdraw={(entry) => setOpen({ kind: 'withdraw', session: entry })}
              />
            ))}
          </RequestSection>
        </>
      )}
      <p className="animate-fade-in text-caption text-fg-tertiary">
        {t('footnote', { days: rules.requestExpiryDays })}
      </p>

      <AcceptRequestDialog
        request={requestFor('accept')}
        onCancel={close}
        onConfirm={accept}
        onClosed={() => focusSection('received')}
      />
      <DeclineRequestDialog
        request={requestFor('decline')}
        onCancel={close}
        onConfirm={decline}
        onClosed={() => focusSection('received')}
      />
      <SuggestTimeDialog request={requestFor('suggest')} onCancel={close} onSend={suggest} />
      <WithdrawRequestDialog
        session={open?.kind === 'withdraw' ? open.session : null}
        onCancel={close}
        onConfirm={withdraw}
        onClosed={() => focusSection('sent')}
      />
    </div>
  );
}

function RequestsEmpty({ headingRef }: { headingRef: Ref<HTMLHeadingElement> }) {
  const t = useTranslations('Sessions.requests.empty');
  return (
    <SessionsStateCard
      icon="calendar"
      title={t('title')}
      body={t('body')}
      headingRef={headingRef}
    />
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { PersonAvatar } from '@/features/matching/components/partner-bits';
import { PresenceStatusText } from '@/lib/presence/presence-status-text';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import type { StudyTime } from '@/features/matching/api/contract';

import type { HomePartner } from '../lib/home-view';
import { ConnectDialog } from './connect-dialog';
import {
  CARD,
  CardEmpty,
  CardError,
  CardHeader,
  CardLink,
  PartnerCardsLoading,
  PILL,
} from './home-card';

/** What happened to a request: sent, or not (the caller has already said why). */
export type ConnectResult = 'sent' | 'failed';

export type PartnersState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; partners: readonly HomePartner[] };

type PartnersCardProps = {
  state: PartnersState;
  /** The main exam's name, for the empty state. */
  examName: string;
  /** The longest request note allowed. */
  maxNoteLength?: number;
  /** Before the popup opens; false keeps it shut (the weekly limit is reached). */
  canConnect?: () => boolean;
  /** Sends the request (with any suggested times); the card confirms it when it's `sent`. */
  onSend: (partner: HomePartner, message: string, times: StudyTime[]) => Promise<ConnectResult>;
  /** The Connect popup offers your study times to suggest (live Home only). */
  suggestsTimes?: boolean;
};

/**
 * Recommended partners (design "Recommended partners"): three cards with the match score
 * and why they match. Connect opens the request popup; once sent, the button reads
 * "Request sent" and a toast confirms it. Phones scroll the cards sideways with snapping.
 * With no suggestions yet, an empty state points to Find partners; while loading, three
 * card skeletons; a failure stays inside the card with Try again.
 */
export function PartnersCard({
  state,
  examName,
  maxNoteLength,
  canConnect = () => true,
  onSend,
  suggestsTimes = false,
}: PartnersCardProps) {
  const t = useTranslations('Home.partners');
  const connect = useTranslations('Home.connect');
  const [connecting, setConnecting] = useState<HomePartner | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [sentIds, setSentIds] = useState<ReadonlySet<string>>(() => new Set());
  const partners = state.status === 'ready' ? state.partners : [];

  const send = async (partner: HomePartner, message: string, times: StudyTime[]) => {
    setIsSending(true);
    let result: ConnectResult = 'failed';
    try {
      result = await onSend(partner, message, times);
    } finally {
      setIsSending(false);
    }
    setConnecting(null);
    if (result !== 'sent') return;
    setSentIds((ids) => new Set(ids).add(partner.id));
    notify.success({
      id: `connect-${partner.id}`,
      title: connect('sentTitle'),
      description: connect('sentBody', { name: partner.name }),
      dismissLabel: connect('dismiss'),
    });
  };

  return (
    <section aria-labelledby="partners" className={CARD}>
      <CardHeader
        id="partners"
        title={t('title')}
        action={
          partners.length > 0 ? (
            <CardLink href={SHELL_ROUTES.partners}>{t('seeAll')}</CardLink>
          ) : undefined
        }
      />
      {state.status === 'loading' ? <PartnerCardsLoading label={t('loading')} /> : null}
      {state.status === 'error' ? (
        <CardError title={t('errorTitle')} onRetry={state.retry} />
      ) : null}
      {state.status === 'ready' && partners.length === 0 ? (
        <CardEmpty
          icon="search-user"
          title={t('emptyTitle')}
          body={t('emptyBody', { exam: examName })}
          action={{ href: SHELL_ROUTES.partners, label: t('browse') }}
        />
      ) : null}
      {partners.length > 0 ? (
        <ul className="relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:snap-none md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 md:pb-0">
          {partners.map((partner) => (
            <PartnerCard
              key={partner.id}
              partner={partner}
              isSent={partner.isRequested || sentIds.has(partner.id)}
              onConnect={() => {
                if (canConnect()) setConnecting(partner);
              }}
            />
          ))}
        </ul>
      ) : null}
      <ConnectDialog
        partner={connecting}
        maxLength={maxNoteLength}
        isSending={isSending}
        onCancel={() => {
          if (!isSending) setConnecting(null);
        }}
        onSend={(partner, message, times) => void send(partner, message, times)}
        suggestsTimes={suggestsTimes}
      />
    </section>
  );
}

type PartnerCardProps = {
  partner: HomePartner;
  isSent: boolean;
  onConnect: () => void;
};

function PartnerCard({ partner, isSent, onConnect }: PartnerCardProps) {
  const t = useTranslations('Home.partners');
  return (
    <li className="flex w-[260px] shrink-0 animate-fade-in snap-start flex-col gap-3 rounded-lg border border-line bg-surface p-4 transition-[border-color,box-shadow] duration-150 ease-out hover:border-line-strong hover:shadow-elevation-sm md:w-auto">
      <div className="flex items-center gap-3">
        <PersonAvatar
          initials={partner.initials}
          tone={partner.tone}
          photoUrl={partner.photoUrl}
          size={44}
          status={partner.presence ?? null}
        />
        <div className="flex min-w-0 flex-col">
          <p className="truncate text-body-md font-medium text-fg">{partner.name}</p>
          {/* Fields they hide arrive empty and are left out. */}
          <p className="text-caption text-fg-secondary">
            {partner.profession}
            {partner.profession && partner.city ? <br /> : null}
            {partner.city}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={cn(PILL, 'bg-success-bg text-success-fg')}>
          {t('match', { percent: partner.match })}
        </span>
        <PresenceStatusText status={partner.presence ?? null} name={partner.name} />
        {/* A related exam (same category): the first reason names it. */}
        {partner.matchKind === 'category' ? (
          <span className={cn(PILL, 'animate-fade-in bg-info-bg text-info-fg')}>
            {t('related')}
          </span>
        ) : null}
      </div>
      <ul aria-label={t('whyMatch')} className="flex flex-1 flex-col gap-1">
        {partner.reasons.map((reason, index) => (
          <li key={reason} className="flex items-start gap-2 text-caption text-fg-secondary">
            <ShellIcon name="check" size={14} className="mt-px text-icon-success" />
            <span className="md:hidden">{partner.reasonsShort?.[index] ?? reason}</span>
            <span className="hidden md:inline">{reason}</span>
          </li>
        ))}
      </ul>
      {isSent ? (
        // Stays focusable (aria-disabled) so focus has somewhere to return after the popup.
        <button
          type="button"
          aria-disabled
          aria-label={t('requestSentLabel', { name: partner.name })}
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'sm' }),
            'h-10 animate-fade-in cursor-default border-0 bg-action-disabled text-fg-disabled hover:bg-action-disabled md:h-8',
          )}
        >
          <ShellIcon name="check" size={16} />
          {t('requestSent')}
        </button>
      ) : (
        <button
          type="button"
          onClick={onConnect}
          aria-haspopup="dialog"
          aria-label={t('connectLabel', { name: partner.name })}
          className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'h-10 md:h-8')}
        >
          <ShellIcon name="plus" size={16} className="text-icon-strong" />
          {t('connect')}
        </button>
      )}
    </li>
  );
}

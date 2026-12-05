'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { SAMPLE_EXAM, type SamplePartner } from '../lib/sample-home';
import { ConnectDialog } from './connect-dialog';
import { CARD, CardEmpty, CardHeader, CardLink, PILL } from './home-card';

/**
 * Recommended partners (design "Recommended partners"): three cards with the match score
 * and why they match. Connect opens the request popup; once sent, the button reads
 * "Request sent" and a toast confirms it. Phones scroll the cards sideways with snapping.
 * With no suggestions yet, an empty state points to Find partners.
 */
export function PartnersCard({ partners }: { partners: readonly SamplePartner[] }) {
  const t = useTranslations('Home.partners');
  const connect = useTranslations('Home.connect');
  const [connecting, setConnecting] = useState<SamplePartner | null>(null);
  const [sentIds, setSentIds] = useState<ReadonlySet<string>>(() => new Set());

  const send = (partner: SamplePartner) => {
    setSentIds((ids) => new Set(ids).add(partner.id));
    setConnecting(null);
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
      {partners.length === 0 ? (
        <CardEmpty
          icon="search-user"
          title={t('emptyTitle')}
          body={t('emptyBody', { exam: SAMPLE_EXAM.name })}
          action={{ href: SHELL_ROUTES.partners, label: t('browse') }}
        />
      ) : (
        <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:snap-none md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 md:pb-0">
          {partners.map((partner) => (
            <PartnerCard
              key={partner.id}
              partner={partner}
              isSent={sentIds.has(partner.id)}
              onConnect={() => setConnecting(partner)}
            />
          ))}
        </ul>
      )}
      <ConnectDialog partner={connecting} onCancel={() => setConnecting(null)} onSend={send} />
    </section>
  );
}

type PartnerCardProps = {
  partner: SamplePartner;
  isSent: boolean;
  onConnect: () => void;
};

function PartnerCard({ partner, isSent, onConnect }: PartnerCardProps) {
  const t = useTranslations('Home.partners');
  return (
    <li className="flex w-[260px] shrink-0 snap-start flex-col gap-3 rounded-lg border border-line bg-surface p-4 transition-[border-color,box-shadow] duration-150 ease-out hover:border-line-strong hover:shadow-elevation-sm md:w-auto">
      <div className="flex items-center gap-3">
        <Avatar initials={partner.initials} tone={partner.tone} size={44} />
        <div className="flex min-w-0 flex-col">
          <p className="truncate text-body-md font-medium text-fg">{partner.name}</p>
          <p className="text-caption text-fg-secondary">
            {partner.profession}
            <br />
            {partner.city}
          </p>
        </div>
      </div>
      <span className={cn(PILL, 'self-start bg-success-bg text-success-fg')}>
        {t('match', { percent: partner.match })}
      </span>
      <ul aria-label={t('whyMatch')} className="flex flex-1 flex-col gap-1">
        {partner.reasons.map((reason, index) => (
          <li key={reason} className="flex items-start gap-2 text-caption text-fg-secondary">
            <ShellIcon name="check" size={14} className="mt-px text-icon-success" />
            <span className="md:hidden">{partner.reasonsShort[index] ?? reason}</span>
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

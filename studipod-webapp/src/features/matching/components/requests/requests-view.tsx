'use client';

import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { gmtLabel, type Candidate, type PartnerRequest } from '../../lib/sample-partners';
import { CARD, PersonAvatar, Pill } from '../partner-bits';

type RequestsViewProps = {
  received: readonly PartnerRequest[];
  /** Requests this candidate sent from Discover, still waiting for an answer. */
  sent: readonly Candidate[];
  onAccept: (request: PartnerRequest) => void;
  onDecline: (request: PartnerRequest) => void;
  onViewProfile: (id: string) => void;
  onWithdraw: (candidate: Candidate) => void;
};

function Panel({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={cn(CARD, 'flex flex-col gap-4 p-4 md:p-5')}>
      <h2 id={titleId} className="flex items-center gap-2 text-h4 font-semibold text-fg">
        {title}
        <span className="rounded-full bg-subtle px-2 py-0.5 text-caption font-medium text-fg-secondary">
          {count}
        </span>
      </h2>
      {children}
    </section>
  );
}

function EmptyLine({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex animate-fade-in items-center gap-3">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-icon-brand"
      >
        <ShellIcon name="search-user" size={18} />
      </span>
      <div className="flex flex-col">
        <p className="text-body-md font-medium text-fg">{title}</p>
        <p className="text-caption text-fg-secondary">{body}</p>
      </div>
    </div>
  );
}

/**
 * Requests (design "Partners — requests"): received requests with their note, View profile,
 * Decline and Accept; then the ones you sent, which wait until answered or withdrawn.
 */
export function RequestsView({
  received,
  sent,
  onAccept,
  onDecline,
  onViewProfile,
  onWithdraw,
}: RequestsViewProps) {
  const t = useTranslations('Partners.requests');

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <Panel title={t('received')} count={received.length}>
        {received.length === 0 ? (
          <EmptyLine title={t('receivedEmpty')} body={t('receivedEmptyBody')} />
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {received.map((request) => (
              <li
                key={request.id}
                data-request={request.id}
                className="flex flex-col gap-3 py-4 first:pt-0 md:flex-row md:items-start md:gap-4"
              >
                <div className="flex min-w-0 flex-1 gap-3">
                  <PersonAvatar initials={request.initials} tone={request.tone} size={44} />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-body-md font-medium text-fg">{request.name}</span>
                      <Pill tone="success">{t('meta', { percent: request.match })}</Pill>
                      <span className="text-caption text-fg-tertiary">{request.sentAgo}</span>
                    </p>
                    <p className="text-caption text-fg-secondary">
                      {t('details', {
                        profession: request.profession,
                        city: request.city,
                        gmt: gmtLabel(request.gmtOffset),
                      })}
                    </p>
                    <blockquote className="mt-1 rounded-lg bg-canvas px-3 py-2 text-body-sm text-fg-secondary">
                      “{request.message}”
                    </blockquote>
                    <button
                      type="button"
                      onClick={() => onViewProfile(request.id)}
                      className="h-9 cursor-pointer self-start rounded-md text-body-sm font-medium text-link underline-offset-4 hover:underline focus-visible:shadow-focus focus-visible:outline-none md:h-7"
                    >
                      {t('viewProfile')}
                    </button>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2 md:pt-0.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onDecline(request)}
                    aria-label={t('declineLabel', { name: request.name })}
                    className="h-11 flex-1 md:h-9 md:flex-none"
                  >
                    {t('decline')}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => onAccept(request)}
                    aria-label={t('acceptLabel', { name: request.name })}
                    className="h-11 flex-1 md:h-9 md:flex-none"
                  >
                    <ShellIcon name="check" size={16} />
                    {t('accept')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-caption text-fg-tertiary">{t('note')}</p>
      </Panel>

      <Panel title={t('sent')} count={sent.length}>
        {sent.length === 0 ? (
          <EmptyLine title={t('sentEmpty')} body={t('sentEmptyBody')} />
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {sent.map((candidate) => (
              <li
                key={candidate.id}
                className="flex animate-fade-in items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <PersonAvatar initials={candidate.initials} tone={candidate.tone} size={40} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="text-body-md font-medium text-fg">{candidate.name}</p>
                  <p className="text-caption text-fg-tertiary">{t('sentWaiting')}</p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onWithdraw(candidate)}
                  aria-label={t('withdrawLabel', { name: candidate.name })}
                  className="h-11 md:h-9"
                >
                  {t('withdraw')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

'use client';

import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { PresenceStatusText } from '@/lib/presence/presence-status-text';
import { cn } from '@/lib/utilities/cn';

import type { ReceivedRequest, SentRequest } from '../../api/contract';
import { gmtLabel, toneFor } from '../../lib/discover-filters';
import { partnerPresence } from '../../lib/partner-presence';
import { CARD, PersonAvatar, Pill } from '../partner-bits';

type RequestsViewProps = {
  received: readonly ReceivedRequest[];
  /** Requests this candidate sent from Discover, still waiting for an answer. */
  sent: readonly SentRequest[];
  /** How long requests stay open (set on the admin dashboard). */
  expiryDays: number;
  onAccept: (request: ReceivedRequest) => void;
  onDecline: (request: ReceivedRequest) => void;
  onViewProfile: (id: string) => void;
  onWithdraw: (request: SentRequest) => void;
};

const DAY_MS = 86_400_000;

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
  expiryDays,
  onAccept,
  onDecline,
  onViewProfile,
  onWithdraw,
}: RequestsViewProps) {
  const t = useTranslations('Partners.requests');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const ago = (iso: string) => format.relativeTime(new Date(iso), now);
  const daysLeft = (iso: string) =>
    Math.max(1, Math.ceil((Date.parse(iso) - now.getTime()) / DAY_MS));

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
                  <PersonAvatar
                    initials={request.candidate.initials}
                    tone={toneFor(request.candidate.id)}
                    photoUrl={request.candidate.photoUrl}
                    size={44}
                    status={partnerPresence(request.candidate)}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-body-md font-medium text-fg">
                        {request.candidate.name}
                      </span>
                      <Pill tone="success">{t('meta', { percent: request.candidate.match })}</Pill>
                      <span className="text-caption text-fg-tertiary">
                        {ago(request.createdAt)}
                      </span>
                    </p>
                    <PresenceStatusText
                      status={partnerPresence(request.candidate)}
                      name={request.candidate.name}
                    />
                    <p className="text-caption text-fg-secondary">
                      {request.candidate.gmtOffset === null
                        ? t('detailsNoTimezone', {
                            profession: request.candidate.profession,
                            city: request.candidate.city,
                          })
                        : t('details', {
                            profession: request.candidate.profession,
                            city: request.candidate.city,
                            gmt: gmtLabel(request.candidate.gmtOffset),
                          })}
                    </p>
                    {request.note ? (
                      <blockquote className="mt-1 rounded-lg bg-canvas px-3 py-2 text-body-sm break-words text-fg-secondary">
                        “{request.note}”
                      </blockquote>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onViewProfile(request.candidate.id)}
                      data-request-profile={request.candidate.id}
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
                    aria-label={t('declineLabel', { name: request.candidate.name })}
                    className="h-11 flex-1 md:h-9 md:flex-none"
                  >
                    {t('decline')}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => onAccept(request)}
                    aria-label={t('acceptLabel', { name: request.candidate.name })}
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
        <p className="text-caption text-fg-tertiary">{t('note', { days: expiryDays })}</p>
      </Panel>

      <Panel title={t('sent')} count={sent.length}>
        {sent.length === 0 ? (
          <EmptyLine title={t('sentEmpty')} body={t('sentEmptyBody')} />
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {sent.map((request) => (
              <li
                key={request.id}
                data-request={request.id}
                className="flex animate-fade-in items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <PersonAvatar
                  initials={request.candidate.initials}
                  tone={toneFor(request.candidate.id)}
                  photoUrl={request.candidate.photoUrl}
                  size={40}
                  status={partnerPresence(request.candidate)}
                />
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="flex flex-wrap items-center gap-x-2 text-body-md font-medium text-fg">
                    {request.candidate.name}
                    <PresenceStatusText
                      status={partnerPresence(request.candidate)}
                      name={request.candidate.name}
                    />
                  </p>
                  <p className="text-caption text-fg-tertiary">
                    {t('sentWaiting', { days: daysLeft(request.expiresAt) })}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onWithdraw(request)}
                  aria-label={t('withdrawLabel', { name: request.candidate.name })}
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

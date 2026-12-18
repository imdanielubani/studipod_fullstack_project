'use client';

import { useFormatter, useLocale, useNow, useTimeZone, useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { PresenceStatusText } from '@/lib/presence/presence-status-text';
import { formatClock } from '@/lib/utilities/clock';
import { cn } from '@/lib/utilities/cn';

import type { ReceivedRequest, SentRequest, SuggestedTime } from '../../api/contract';
import { gmtLabel, toneFor } from '../../lib/discover-filters';
import { partnerPresence } from '../../lib/partner-presence';
import { showTime } from '../../lib/study-times';
import { ActionsMenu, type MenuItem } from '../my-partners/partner-actions-menu';
import { CARD, PersonAvatar, Pill } from '../partner-bits';

export type ReceivedAction = 'accept' | 'decline' | 'viewProfile' | 'block' | 'report';
export type SentAction = 'viewProfile' | 'withdraw';

const RECEIVED_ITEMS: MenuItem<ReceivedAction>[] = [
  { action: 'accept', icon: 'check' },
  { action: 'decline', icon: 'x' },
  { action: 'viewProfile', icon: 'user' },
  { action: 'block', icon: 'alert', isDanger: true, dividerBefore: true },
  { action: 'report', icon: 'info', isDanger: true },
];

const SENT_ITEMS: MenuItem<SentAction>[] = [
  { action: 'viewProfile', icon: 'user' },
  { action: 'withdraw', icon: 'x', dividerBefore: true },
];

type RequestsViewProps = {
  received: readonly ReceivedRequest[];
  /** Requests this candidate sent from Discover, still waiting for an answer. */
  sent: readonly SentRequest[];
  /** How long requests stay open (set on the admin dashboard). */
  expiryDays: number;
  onReceivedAction: (request: ReceivedRequest, action: ReceivedAction) => void;
  onSentAction: (request: SentRequest, action: SentAction) => void;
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
 * The times suggested with a request, in your own time zone: "Thu 18 Dec 6:30 PM to 9:00 PM",
 * with "You're both free" on the ones that suit both of you.
 */
function SuggestedTimes({
  times,
  title,
  firstName,
}: {
  times: readonly SuggestedTime[];
  title: string;
  firstName: string;
}) {
  const t = useTranslations('Partners.requests');
  const locale = useLocale();
  const timeZone = useTimeZone();
  const titleId = useId();
  if (times.length === 0) return null;
  return (
    <div className="mt-1 flex flex-col gap-1.5">
      <p id={titleId} className="flex items-center gap-1.5 text-caption font-medium text-fg">
        <ShellIcon name="calendar" size={14} className="text-icon-brand" />
        {title}
      </p>
      <ul aria-labelledby={titleId} className="flex enter-stagger flex-wrap gap-1.5">
        {times.map((time) => {
          const view = showTime(time, locale, timeZone);
          return (
            <li
              key={view.key}
              data-suggested-time={view.key}
              className={cn(
                'inline-flex flex-wrap items-center gap-x-1.5 rounded-lg border px-2.5 py-1 text-caption',
                time.bothFree
                  ? 'border-success-subtle bg-success-bg text-success-fg'
                  : 'border-line bg-canvas text-fg-secondary',
              )}
            >
              <span className="font-medium text-fg">{view.dayLabel}</span>
              <span className="whitespace-nowrap">
                {t('range', { start: formatClock(view.start), end: formatClock(view.end) })}
              </span>
              {view.isTheirClock ? <span>{t('theirClock', { firstName })}</span> : null}
              {time.bothFree ? (
                <span className="inline-flex items-center gap-0.5 font-medium">
                  <ShellIcon name="check" size={12} />
                  {t('bothFree')}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Requests (design "Partners — requests"): received requests with their note and the times
 * they suggested, then the ones you sent, which wait until answered or withdrawn. Each row
 * has a ⋯ menu, the same as My partners (a centred popup on phones): Accept, Decline, View
 * profile, Block and Report on received ones; View profile and Withdraw on sent ones.
 */
export function RequestsView({
  received,
  sent,
  expiryDays,
  onReceivedAction,
  onSentAction,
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
                className="flex animate-fade-in gap-3 py-4 first:pt-0 last:pb-0"
              >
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
                    <span className="text-caption text-fg-tertiary">{ago(request.createdAt)}</span>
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
                    <blockquote className="mt-1 rounded-lg bg-canvas px-3 py-2 text-body-sm break-words whitespace-pre-line text-fg-secondary">
                      “{request.note}”
                    </blockquote>
                  ) : null}
                  <SuggestedTimes
                    times={request.suggestedTimes}
                    title={t('suggested')}
                    firstName={request.candidate.firstName}
                  />
                </div>
                <div className="shrink-0 self-start">
                  <ActionsMenu
                    items={RECEIVED_ITEMS}
                    title={request.candidate.name}
                    label={t('actionsReceived', { name: request.candidate.name })}
                    labelOf={(action) => t(`menu.${action}`)}
                    onAction={(action) => onReceivedAction(request, action)}
                    triggerData={{ 'data-request-actions': request.id }}
                    profileId={request.candidate.id}
                  />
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
                className="flex animate-fade-in items-start gap-3 py-3 first:pt-0 last:pb-0"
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
                  <SuggestedTimes
                    times={request.suggestedTimes}
                    title={t('suggestedSent')}
                    firstName={request.candidate.firstName}
                  />
                </div>
                <div className="shrink-0">
                  <ActionsMenu
                    items={SENT_ITEMS}
                    title={request.candidate.name}
                    label={t('actionsSent', { name: request.candidate.name })}
                    labelOf={(action) => t(`menu.${action}`)}
                    onAction={(action) => onSentAction(request, action)}
                    triggerData={{ 'data-request-actions': request.id }}
                    profileId={request.candidate.id}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

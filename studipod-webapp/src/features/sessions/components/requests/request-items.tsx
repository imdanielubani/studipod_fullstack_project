'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode, Ref } from 'react';

import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { ActionMenu, type ActionMenuItem } from '@/features/messaging/components/action-menu';
import { formatClock } from '@/lib/utilities/clock';

import { personOf, type IncomingRequest, type UpcomingSession } from '../../lib/sample-sessions';
import { MORE_BUTTON, StatusBadge } from '../session-bits';
import { showDates } from '../../lib/session-dates';

export type RequestAction = 'accept' | 'suggest' | 'decline';
export type SentAction = 'withdraw';

/**
 * A section of Requests: tablet and desktop show one white card with a heading, a count and
 * rows split by lines; phones show the heading above a card per request.
 */
export function RequestSection({
  title,
  count,
  tone,
  headingRef,
  emptyText,
  children,
}: {
  title: string;
  count: number;
  tone: 'brand' | 'neutral';
  headingRef: Ref<HTMLHeadingElement>;
  emptyText: string;
  children: ReactNode;
}) {
  return (
    <section className="flex animate-enter flex-col gap-3 md:gap-4 md:rounded-2xl md:border md:border-line md:bg-surface md:p-5">
      <div className="flex items-center gap-2">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-h4 font-semibold text-fg focus-visible:outline-none"
        >
          {title}
        </h2>
        <StatusBadge tone={tone} key={count} className="animate-pop">
          {count}
        </StatusBadge>
      </div>
      {count > 0 ? (
        <ul className="flex enter-stagger flex-col gap-3 md:gap-0">{children}</ul>
      ) : (
        <p className="animate-fade-in text-body-sm text-fg-tertiary">{emptyText}</p>
      )}
    </section>
  );
}

const ITEM =
  'flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 md:items-center md:gap-4 md:rounded-none md:border-x-0 md:border-t md:border-b-0 md:bg-transparent md:px-0 md:py-4 md:first:border-t-0 md:first:pt-0 md:last:pb-0';

/** One request waiting for your answer, with Accept, Suggest another time and Decline. */
export function IncomingRequestItem({
  request,
  onAction,
}: {
  request: IncomingRequest;
  onAction: (request: IncomingRequest, action: RequestAction) => void;
}) {
  const t = useTranslations('Sessions.requests');
  const partner = personOf(request.partnerId);
  const items: readonly ActionMenuItem<RequestAction>[] = [
    { id: 'accept', label: t('menu.accept'), icon: 'check' },
    { id: 'suggest', label: t('menu.suggest'), icon: 'clock' },
    { id: 'decline', label: t('menu.decline'), icon: 'x', isDanger: true },
  ];

  return (
    <li className={ITEM}>
      <Avatar
        initials={partner.initials}
        tone={partner.tone}
        photoUrl={partner.photoUrl}
        size={48}
        className="max-md:size-11"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-body-md font-medium text-fg">
          {t('nameSubject', { name: partner.name, subject: request.subject })}
        </p>
        <p className="text-body-sm text-fg-secondary">
          {t('whenExam', {
            date: showDates(request.date),
            start: formatClock(request.start),
            end: formatClock(request.end),
            minutes: request.minutes,
            exam: request.exam,
          })}
        </p>
        {request.replaces ? (
          <p className="text-caption text-fg-secondary">
            {t('newTime', {
              date: showDates(request.replaces.date),
              start: formatClock(request.replaces.start),
            })}
          </p>
        ) : null}
        {/* Why it suits you, when known (the sample works it out from your availability). */}
        {request.fit ? (
          <p className="flex items-start gap-2 text-caption text-success-fg">
            <ShellIcon name="check-circle" size={14} className="mt-px text-icon-success" />
            <span className="min-w-0">{t('fits', { fit: request.fit })}</span>
          </p>
        ) : null}
        {request.suggested ? (
          <p key={request.suggested.id} className="animate-fade-in text-caption text-fg-tertiary">
            {t('suggested', {
              date: showDates(request.suggested.date),
              start: formatClock(request.suggested.start),
              firstName: partner.firstName,
            })}
          </p>
        ) : request.expires ? (
          <p className="text-caption text-fg-tertiary">
            {t('sentExpires', {
              sent: showDates(request.sent),
              expires: showDates(request.expires),
            })}
          </p>
        ) : null}
      </div>
      <ActionMenu
        label={t('menu.requestLabel', { name: partner.name })}
        title={t('nameSubject', { name: partner.name, subject: request.subject })}
        items={items}
        onSelect={(action) => onAction(request, action)}
        triggerClassName={MORE_BUTTON}
      />
    </li>
  );
}

/** "Sent 25 Nov" from the timeline step "Wed 25 Nov, 18:40". */
function sentDayOf(session: UpcomingSession): string {
  const step = session.timeline.find((entry) => entry.kind === 'proposed');
  return step && 'at' in step ? (step.at.split(',')[0] ?? step.at) : session.date;
}

/** One request you sent that the partner hasn't answered, with Withdraw request. */
export function SentRequestItem({
  session,
  onWithdraw,
}: {
  session: UpcomingSession;
  onWithdraw: (session: UpcomingSession) => void;
}) {
  const t = useTranslations('Sessions.requests');
  const partner = personOf(session.partnerId);
  const items: readonly ActionMenuItem<SentAction>[] = [
    { id: 'withdraw', label: t('menu.withdraw'), icon: 'trash', isDanger: true },
  ];
  const badge = t('waitingFor', { firstName: partner.firstName });

  return (
    <li className={ITEM}>
      <Avatar
        initials={partner.initials}
        tone={partner.tone}
        photoUrl={partner.photoUrl}
        size={48}
        className="max-md:size-11"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-body-md font-medium text-fg">
          {t('nameSubject', { name: partner.name, subject: session.subject })}
        </p>
        <p className="text-body-sm text-fg-secondary">
          {t('when', {
            date: showDates(session.date),
            start: formatClock(session.start),
            end: formatClock(session.end),
            minutes: session.minutes,
          })}
        </p>
        <p className="text-caption text-fg-tertiary">
          {t('sentExpires', {
            sent: showDates(sentDayOf(session)),
            expires: showDates(session.expires ?? ''),
          })}
        </p>
        <StatusBadge tone="brand" className="mt-1 w-fit md:hidden">
          {badge}
        </StatusBadge>
      </div>
      <StatusBadge tone="brand" className="hidden md:inline-flex">
        {badge}
      </StatusBadge>
      <ActionMenu
        label={t('menu.sentLabel', { name: partner.name })}
        title={t('nameSubject', { name: partner.name, subject: session.subject })}
        items={items}
        onSelect={() => onWithdraw(session)}
        triggerClassName={MORE_BUTTON}
      />
    </li>
  );
}

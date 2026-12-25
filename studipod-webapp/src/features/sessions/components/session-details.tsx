'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { ActionMenu } from '@/features/messaging/components/action-menu';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import { personOf, type TimelineStep, type UpcomingSession } from '../lib/sample-sessions';
import { hasEnded, showDates } from '../lib/session-dates';
import { MORE_BUTTON, OVERLINE } from './session-bits';
import { useSessionMenuItems, type SessionAction } from './session-card';
import { SessionStatusBadge } from './session-status';

/** People with a conversation in Messages; the rest open the Messages list. */
const CONVERSATIONS = new Set(['sarah', 'chidi', 'rahul', 'ben']);

export function messageHrefOf(personId: string): Route {
  return CONVERSATIONS.has(personId)
    ? (`${SHELL_ROUTES.messages}/${personId}` as Route)
    : SHELL_ROUTES.messages;
}

type SessionDetailsProps = {
  session: UpcomingSession;
  isInCalendar: boolean;
  isWaiting?: boolean;
  /** "panel" sits beside the list on desktop; "page" is its own screen on phones and tablets. */
  variant: 'panel' | 'page';
  onAction: (action: SessionAction, session: UpcomingSession) => void;
  /** The no-show preview's main button. */
  onBackToRoom?: () => void;
};

/**
 * A session's details (design "Session details"): status, title, when, length, exam and who
 * can see it, the partner with Message, the status timeline, and Join with a ⋯ menu. On the
 * phone page each part is its own card and Join stays at the bottom of the screen.
 */
export function SessionDetails({
  session,
  isInCalendar,
  isWaiting = false,
  variant,
  onAction,
  onBackToRoom,
}: SessionDetailsProps) {
  const t = useTranslations('Sessions');
  const titleId = useId();
  const partner = personOf(session.partnerId);
  const items = useSessionMenuItems(isInCalendar, session);
  const isPage = variant === 'page';
  const phoneCard = isPage
    ? 'max-md:rounded-2xl max-md:border max-md:border-line max-md:bg-surface max-md:p-4'
    : '';

  const times = {
    date: showDates(session.date),
    start: formatClock(session.start),
    end: formatClock(session.end),
  };
  const when =
    session.status === 'rescheduled' && session.proposedTime
      ? t('detail.whenRescheduled', {
          date: showDates(session.date),
          start: formatClock(session.start),
          newDate: showDates(session.proposedTime.date),
          newStart: formatClock(session.proposedTime.start),
        })
      : session.isToday
        ? t('detail.whenToday', times)
        : t('detail.whenOther', times);

  const joinLabel = isWaiting
    ? t('noShow.backToRoom')
    : hasEnded(session)
      ? t('detail.joinEnded')
      : session.status !== 'confirmed'
        ? t('detail.joinAfterAnswer', { name: partner.firstName })
        : session.isToday
          ? t('detail.joinOpensToday', { time: formatClock(session.joinOpensAt) })
          : t('detail.joinOpensOn', {
              day: session.weekday,
              time: formatClock(session.joinOpensAt),
            });

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        'flex flex-col gap-4',
        isPage
          ? 'max-md:gap-3 md:rounded-2xl md:border md:border-line md:bg-surface md:p-6'
          : 'rounded-2xl border border-line bg-surface p-5',
      )}
    >
      <div className={cn('flex flex-col gap-4', phoneCard)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={cn(OVERLINE, isPage && 'max-md:hidden')}>{t('detail.overline')}</p>
          <SessionStatusBadge session={session} isWaiting={isWaiting} />
        </div>
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {session.title}
        </h2>
        <dl className="flex flex-col gap-3">
          <InfoRow icon="calendar" label={t('detail.when')}>
            {when}
          </InfoRow>
          <InfoRow icon="clock" label={t('detail.length')}>
            {t('detail.lengthValue', { minutes: session.minutes })}
          </InfoRow>
          <InfoRow icon="book" label={t('detail.exam')}>
            {session.exam}
          </InfoRow>
          <InfoRow icon="user" label={t('detail.visibility')}>
            {t(`detail.visibilityValue.${session.visibility}`)}
          </InfoRow>
        </dl>
      </div>

      <div
        className={cn(
          'flex items-center gap-3 rounded-xl bg-canvas p-3',
          isPage && 'max-md:rounded-2xl max-md:border max-md:border-line max-md:bg-surface',
        )}
      >
        <Avatar
          initials={partner.initials}
          tone={partner.tone}
          photoUrl={partner.photoUrl}
          size={36}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body-md font-semibold text-fg">{partner.name}</span>
          <span className="text-caption text-fg-secondary">
            <span className="md:hidden">
              {t('detail.partnerMetaShort', { profession: partner.profession, city: partner.city })}
            </span>
            <span className="hidden md:inline">
              {t('detail.partnerMeta', { profession: partner.profession, city: partner.city })}
            </span>
          </span>
        </span>
        <Link
          href={messageHrefOf(partner.id)}
          aria-label={t('detail.messageLabel', { name: partner.name })}
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'sm' }),
            'size-11 shrink-0 px-0 md:size-auto md:h-9 md:px-3',
          )}
        >
          <ShellIcon name="message" size={18} />
          <span className="hidden md:inline">{t('detail.message')}</span>
        </Link>
      </div>

      <div className={cn('flex flex-col gap-3', phoneCard)}>
        <h3
          className={cn(
            OVERLINE,
            isPage &&
              'max-md:text-body-lg max-md:font-semibold max-md:tracking-normal max-md:text-fg max-md:normal-case',
          )}
        >
          {t('detail.status')}
        </h3>
        <Timeline session={session} isWaiting={isWaiting} />
      </div>

      <div
        className={cn(
          'flex items-center gap-2',
          isPage &&
            'max-md:sticky max-md:bottom-0 max-md:-mx-4 max-md:mt-auto max-md:border-t max-md:border-line max-md:bg-surface max-md:px-4 max-md:pt-3 max-md:pb-[max(12px,env(safe-area-inset-bottom))]',
        )}
      >
        <Button
          size="md"
          className="h-12 flex-1 md:h-10"
          disabled={!isWaiting}
          onClick={onBackToRoom}
        >
          <ShellIcon name="video" size={18} />
          {joinLabel}
        </Button>
        {/* Phones have the ⋯ in the top bar instead. */}
        <div className={cn('flex', isPage && 'max-md:hidden')}>
          <ActionMenu
            label={t('detail.moreLabel')}
            title={session.title}
            items={items}
            onSelect={(action) => onAction(action, session)}
            triggerClassName={cn(MORE_BUTTON, 'md:size-10')}
          />
        </div>
      </div>
    </section>
  );
}

function InfoRow({
  icon,
  label,
  children,
}: {
  icon: ShellIconName;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <ShellIcon name={icon} size={18} className="mt-0.5 shrink-0 text-icon" />
      <div className="flex min-w-0 flex-col">
        <dt className="text-caption text-fg-tertiary">{label}</dt>
        <dd className="text-body-md text-fg">{children}</dd>
      </div>
    </div>
  );
}

type StepView = { key: string; title: string; detail?: string; isDone: boolean };

/** Done steps have green dots joined by a green line; the rest are hollow and grey. */
function Timeline({ session, isWaiting }: { session: UpcomingSession; isWaiting: boolean }) {
  const t = useTranslations('Sessions.detail.timeline');
  const tn = useTranslations('Sessions.noShow');
  const partner = personOf(session.partnerId);

  const viewOf = (step: TimelineStep, index: number): StepView => {
    const key = `${step.kind}-${index}`;
    switch (step.kind) {
      case 'proposed':
        return {
          key,
          title: step.by === 'you' ? t('proposedByYou') : t('proposedBy', { name: partner.name }),
          detail: showDates(step.at),
          isDone: true,
        };
      case 'confirmed':
        return {
          key,
          title: step.by === 'you' ? t('confirmedByYou') : t('confirmedBy', { name: partner.name }),
          detail: showDates(step.at),
          isDone: true,
        };
      case 'newTimeProposed':
        return { key, title: t('newTimeProposed'), detail: showDates(step.at), isDone: true };
      case 'partnerAnswers':
        return {
          key,
          title: t('partnerAnswers', { name: partner.firstName }),
          detail: t('partnerAnswersWhen'),
          isDone: false,
        };
      case 'inProgress':
        return {
          key,
          title: t('inProgress'),
          detail: isWaiting
            ? tn('joinedAt', { time: formatClock('18:58'), firstName: partner.firstName })
            : t('startsAt', { when: showDates(step.startsAt) }),
          isDone: isWaiting,
        };
      case 'completed':
        return { key, title: t('completed'), isDone: false };
    }
  };

  const steps = session.timeline.map(viewOf);

  return (
    <ol className="flex flex-col">
      {steps.map((step, index) => {
        const next = steps[index + 1];
        return (
          <li key={step.key} className="relative flex gap-3 pb-3 last:pb-0">
            {next ? (
              <span
                aria-hidden
                className={cn(
                  'absolute top-3 bottom-0 left-[5px] w-0.5',
                  step.isDone && next.isDone ? 'bg-success' : 'bg-line',
                )}
              />
            ) : null}
            <span
              aria-hidden
              className={cn(
                'relative mt-1 size-3 shrink-0 rounded-full',
                step.isDone ? 'bg-success' : 'border-2 border-line-strong bg-surface',
              )}
            />
            <span className="flex min-w-0 flex-col">
              <span
                className={cn(
                  'text-body-sm',
                  step.isDone ? 'font-medium text-fg' : 'text-fg-secondary',
                )}
              >
                {step.title}
              </span>
              {step.detail ? (
                <span className="text-caption text-fg-tertiary">{step.detail}</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

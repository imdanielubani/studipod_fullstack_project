'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button, buttonVariants } from '@/components/ui/button';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { formatTime, formatWeekday } from '../lib/format';
import { JOIN_OPENS_BEFORE_MIN, SAMPLE_NEXT_SESSION, type SessionTiming } from '../lib/sample-home';
import { CARD, CardHeader, CardLink, PILL } from './home-card';

const MINUTE_MS = 60_000;

type NextSessionCardProps = {
  /** `session`: the next booked session; `empty`: none yet; `error`: it failed to load. */
  status: 'session' | 'empty' | 'error';
  timing: SessionTiming;
  onRetry: () => void;
};

/**
 * Your next session (design "Upcoming sessions"): only the next one; View calendar (All
 * sessions on phones) has the rest. Join opens 10 minutes before the start and turns into
 * the primary "Join now". When none is booked an empty state points to partners; when the
 * sessions fail to load the error stays inside this card so the rest of Home still works.
 */
export function NextSessionCard({ status, timing, onRetry }: NextSessionCardProps) {
  const t = useTranslations('Home.nextSession');
  return (
    <section aria-labelledby="next-session" className={CARD}>
      <CardHeader
        id="next-session"
        title={t('title')}
        action={
          status === 'empty' ? (
            <CardLink href={SHELL_ROUTES.calendar} className="hidden md:inline">
              {t('viewCalendar')}
            </CardLink>
          ) : (
            <CardLink href={SHELL_ROUTES.calendar}>
              <span className="md:hidden">{t('allSessions')}</span>
              <span className="hidden md:inline">{t('viewCalendar')}</span>
            </CardLink>
          )
        }
      />
      {status === 'session' ? <SessionRow timing={timing} /> : null}
      {status === 'empty' ? <EmptySessions /> : null}
      {status === 'error' ? <SessionsError onRetry={onRetry} /> : null}
    </section>
  );
}

function SessionRow({ timing }: { timing: SessionTiming }) {
  const t = useTranslations('Home.nextSession');
  const { topic, partner, minutes } = SAMPLE_NEXT_SESSION;
  const opensAt = formatTime(new Date(timing.start.getTime() - JOIN_OPENS_BEFORE_MIN * MINUTE_MS));
  const isOpen = timing.join === 'open';
  const hasStarted = timing.minutesToStart === 0;

  let phoneLabel = t('joinOpensAt', { time: opensAt });
  if (isOpen) {
    phoneLabel = hasStarted
      ? t('joinNowStarted')
      : t('joinNowStartsIn', { minutes: timing.minutesToStart });
  }
  let caption = t('opensAt', { time: opensAt });
  if (isOpen)
    caption = hasStarted ? t('started') : t('startsIn', { minutes: timing.minutesToStart });

  const joinContent = (
    <>
      <ShellIcon name="video" size={16} className="max-md:size-[18px]" />
      <span className="md:hidden">{phoneLabel}</span>
      <span className="hidden md:inline">{isOpen ? t('joinNow') : t('join')}</span>
    </>
  );
  const joinClass = 'h-12 w-full md:h-8 md:w-auto';

  return (
    <div className="flex animate-fade-in flex-col gap-4 md:flex-row md:items-center">
      <div className="flex flex-1 items-start gap-3 md:items-center md:gap-4">
        <p className="flex h-14 w-[52px] shrink-0 flex-col items-center justify-center rounded-md bg-brand-soft">
          <span className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-link uppercase">
            {formatWeekday(timing.start)}
          </span>
          <span className="text-h3 font-semibold text-info-fg">{timing.start.getDate()}</span>
        </p>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-body-md font-medium text-fg">{topic}</span>
            <span className={cn(PILL, 'bg-success-bg text-success-fg')}>{t('confirmed')}</span>
          </p>
          <p className="text-body-sm text-fg-secondary">
            {t('when', {
              day: timing.day,
              start: formatTime(timing.start),
              end: formatTime(timing.end),
              minutes,
            })}
          </p>
          <p className="flex items-center gap-2">
            <Avatar initials={partner.initials} tone={partner.tone} size={24} />
            <span className="text-caption text-fg-secondary">
              {t('with', { name: partner.name })}
            </span>
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2 md:items-end">
        {isOpen ? (
          // Opens the session room (part of Sessions).
          <Link
            key="open"
            href={SHELL_ROUTES.sessions}
            className={cn(buttonVariants({ size: 'sm' }), joinClass, 'animate-pop')}
          >
            {joinContent}
          </Link>
        ) : (
          <button
            key="waiting"
            type="button"
            disabled
            title={t('joinLocked')}
            className={cn(
              buttonVariants({ variant: 'secondary', size: 'sm' }),
              joinClass,
              'border-0',
            )}
          >
            {joinContent}
          </button>
        )}
        <p aria-live="polite" className="hidden text-caption text-fg-tertiary md:block">
          {caption}
        </p>
      </div>
    </div>
  );
}

function EmptySessions() {
  const t = useTranslations('Home.nextSession');
  const home = useTranslations('Home');
  return (
    <div className="flex animate-fade-in flex-col items-center gap-2 px-2 py-3 text-center md:py-6">
      <span className="mb-2 grid size-12 place-items-center rounded-full bg-brand-soft">
        <ShellIcon name="calendar" size={20} className="text-icon-brand" />
      </span>
      <p className="text-body-md font-medium text-fg">{t('emptyTitle')}</p>
      <p className="text-body-sm text-fg-secondary">{t('emptyBody')}</p>
      <Link
        href={SHELL_ROUTES.partners}
        className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'mt-1 max-md:h-10')}
      >
        {home('findPartner')}
      </Link>
    </div>
  );
}

function SessionsError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('Home.nextSession');
  return (
    <div
      role="alert"
      className="flex animate-fade-in flex-col gap-3 rounded-lg border border-danger-subtle bg-danger-bg p-4 md:flex-row md:items-center"
    >
      <div className="flex flex-1 items-start gap-3 md:items-center">
        <ShellIcon name="alert" size={20} className="text-icon-danger" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-body-md font-medium text-danger-fg">{t('errorTitle')}</p>
          <p className="text-body-sm text-fg">
            <span className="md:hidden">{t('errorBodyShort')}</span>
            <span className="hidden md:inline">{t('errorBody')}</span>
          </p>
        </div>
      </div>
      <Button variant="secondary" size="sm" onClick={onRetry} className="max-md:h-10">
        <ShellIcon name="refresh" size={16} className="text-icon-strong" />
        {t('tryAgain')}
      </Button>
    </div>
  );
}

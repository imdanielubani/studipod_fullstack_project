'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { joinSessionRoom } from '@/features/sessions/api/room-api';
import { personOf, SESSIONS_ROUTES } from '@/features/sessions/lib/sample-sessions';
import { useBookingRules } from '@/features/sessions/lib/sessions-store';
import { cn } from '@/lib/utilities/cn';

import { formatTime, formatWeekday } from '../lib/format';
import type { NextSession } from '../lib/sample-home';
import { CARD, CardEmpty, CardError, CardHeader, CardLink, PILL } from './home-card';

const MINUTE_MS = 60_000;

type NextSessionCardProps = {
  /** `session`: the next booked session; `empty`: none yet; `error`: it failed to load. */
  status: 'session' | 'empty' | 'error';
  /** Needed when `status` is `session`. */
  next: NextSession | null;
  onRetry: () => void;
};

/**
 * Your next session (design "Upcoming sessions"): only the next one; View calendar (All
 * sessions on phones) has the rest. Join opens before the start (10 minutes by default) and turns into
 * the primary "Join now", which does what Join does on Sessions: opens the session, records the
 * room join (`POST /sessions/:id/room/join`, real API only, never blocking) and says video rooms
 * are on their way. When none is booked an empty state points to partners; when the
 * sessions fail to load the error stays inside this card so the rest of Home still works.
 */
export function NextSessionCard({ status, next, onRetry }: NextSessionCardProps) {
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
      {status === 'session' && next ? <SessionRow next={next} /> : null}
      {status === 'empty' ? <EmptySessions /> : null}
      {status === 'error' ? <SessionsError onRetry={onRetry} /> : null}
    </section>
  );
}

function SessionRow({ next }: { next: NextSession }) {
  const t = useTranslations('Home.nextSession');
  const tSessions = useTranslations('Sessions');
  const { session, timing } = next;
  const { title: topic, minutes } = session;
  const partner = personOf(session.partnerId);
  const { joinOpensMinutes } = useBookingRules();
  const opensAt = formatTime(new Date(timing.start.getTime() - joinOpensMinutes * MINUTE_MS));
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

  // As on Sessions: recorded now (so a partner who hasn't come is told), then the room notice.
  const joinRoom = () => {
    void joinSessionRoom(session.id);
    notify.info({
      id: 'video-room',
      title: tSessions('noShow.roomSoonTitle'),
      description: tSessions('noShow.roomSoonBody'),
      dismissLabel: tSessions('toasts.dismiss'),
    });
  };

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
              date: timing.date,
              start: formatTime(timing.start),
              end: formatTime(timing.end),
              minutes,
            })}
          </p>
          <p className="flex items-center gap-2">
            <Avatar
              initials={partner.initials}
              tone={partner.tone}
              photoUrl={partner.photoUrl}
              size={24}
            />
            <span className="text-caption text-fg-secondary">
              {t('with', { name: partner.name })}
            </span>
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2 md:items-end">
        {isOpen ? (
          // Opens the session on Sessions, as its Join does.
          <Link
            key="open"
            href={SESSIONS_ROUTES.detail(session.id)}
            onClick={joinRoom}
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
    <CardEmpty
      icon="calendar"
      title={t('emptyTitle')}
      body={t('emptyBody')}
      action={{ href: SHELL_ROUTES.partners, label: home('findPartner') }}
    />
  );
}

function SessionsError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('Home.nextSession');
  return (
    <CardError
      title={t('errorTitle')}
      body={t('errorBody')}
      bodyShort={t('errorBodyShort')}
      onRetry={onRetry}
    />
  );
}

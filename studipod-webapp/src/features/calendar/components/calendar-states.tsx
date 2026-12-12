'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button, buttonVariants } from '@/components/ui/button';
import { Bone, FULL_STATE } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { CALENDAR_ROUTES, SAMPLE_ERROR_REFERENCE, SYNC_STOPPED_ON } from '../lib/sample-calendar';
import { CALENDAR_CARD } from './calendar-bits';

/** Design "Calendar, loading": one bone where the calendar goes (the side cards still show). */
export function CalendarLoadingBody() {
  const t = useTranslations('Calendar.states');
  return (
    <div role="status" aria-label={t('loading')}>
      <Bone className="h-[420px] w-full rounded-xl md:h-[560px]" />
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}

/** Phones: bones for the view switch, the month, a heading and two cards. */
export function CalendarLoadingPhone() {
  const t = useTranslations('Calendar.states');
  return (
    <div role="status" aria-label={t('loading')} className="flex flex-col gap-4">
      <Bone className="h-11 w-full rounded-xl" />
      <Bone className="h-[300px] w-full rounded-2xl" />
      <Bone className="mt-1 h-3 w-36" />
      <Bone className="h-16 w-full rounded-2xl" />
      <Bone className="h-16 w-full rounded-2xl" />
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}

/** Design "Calendar, couldn't load": your sessions are safe, Try again, and a reference. */
export function CalendarError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('Calendar.states');
  return (
    <div
      role="alert"
      className={cn(
        FULL_STATE,
        'flex animate-enter flex-col items-center justify-center gap-3 px-4 py-14 text-center',
      )}
    >
      <span
        aria-hidden
        className="grid size-14 place-items-center rounded-full bg-danger-bg text-icon-danger"
      >
        <ShellIcon name="alert" size={24} />
      </span>
      <h2 className="text-h3 font-semibold text-fg">{t('errorTitle')}</h2>
      <p className="max-w-[440px] text-body-md text-fg-secondary">{t('errorBody')}</p>
      <Button size="md" onClick={onRetry} className="mt-1 h-12 md:h-10">
        <ShellIcon name="refresh" size={18} />
        {t('tryAgain')}
      </Button>
      <p className="text-caption text-fg-secondary">
        {t('errorReference', { reference: SAMPLE_ERROR_REFERENCE })}
      </p>
    </div>
  );
}

/** Over an empty week or day: "Nothing booked this week" with Find a partner and New session. */
export function NothingBooked({ isDay }: { isDay: boolean }) {
  const t = useTranslations('Calendar.empty');
  return (
    <div
      className={cn(
        CALENDAR_CARD,
        'flex w-[min(340px,calc(100vw-64px))] animate-pop flex-col items-center gap-2 p-6 text-center shadow-elevation-lg',
      )}
    >
      <ShellIcon name="calendar" size={24} className="text-link" />
      <h2 className="text-body-lg font-semibold text-fg">
        {isDay ? t('dayTitle') : t('weekTitle')}
      </h2>
      <p className="text-body-sm text-fg-secondary">{t('body')}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Link
          href={CALENDAR_ROUTES.partners}
          className={buttonVariants({ variant: 'secondary', size: 'md' })}
        >
          {t('findPartner')}
        </Link>
        <Link href={CALENDAR_ROUTES.newSession} className={buttonVariants({ size: 'md' })}>
          <ShellIcon name="plus" size={18} />
          {t('newSession')}
        </Link>
      </div>
    </div>
  );
}

/** Design "sync stopped": the red banner across the top with Reconnect. */
export function SyncStoppedBanner({ onReconnect }: { onReconnect: () => void }) {
  const t = useTranslations('Calendar.banner');
  return (
    <div
      role="alert"
      className="flex animate-enter flex-wrap items-center gap-3 rounded-2xl border border-danger-subtle bg-danger-bg px-4 py-3 md:flex-nowrap md:px-5"
    >
      <ShellIcon
        name="alert"
        size={20}
        className="shrink-0 self-start text-icon-danger md:self-center"
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-body-md font-medium text-danger-fg">{t('title')}</p>
        <p className="text-body-sm text-fg">{t('body', { date: SYNC_STOPPED_ON })}</p>
      </div>
      <Button size="md" onClick={onReconnect} className="max-md:w-full">
        {t('reconnect')}
      </Button>
    </div>
  );
}

'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { personOf } from '@/features/sessions/lib/sample-sessions';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import { today } from '../lib/calendar-clock';
import {
  daysBetween,
  monthLabel,
  preferredDate,
  shortDate,
  type IsoDate,
} from '../lib/calendar-dates';
import type { CalendarEvent } from '../lib/calendar-events';
import { useSyncedLine } from '@/features/settings/components/calendars/calendar-connections';

import { nextExamDay, type CalendarExams } from '../lib/calendar-exams';
import { useCalendarTimezones } from '../lib/use-calendar-timezones';
import { useGoogleSync } from '../lib/use-google-sync';
import { CALENDAR_CARD, CARD_TITLE, EventStatusBadge, ExamBadge } from './calendar-bits';
import { SecondTimezoneControl } from './second-timezone';

const SIDE_CARD = cn(CALENDAR_CARD, 'flex flex-col gap-3 p-4');
const LINK_BUTTON =
  '-mx-1 cursor-pointer self-start rounded-sm px-1 text-left text-body-md font-medium text-link transition-colors duration-150 hover:underline focus-visible:shadow-focus focus-visible:outline-none';

/**
 * "Your exam days": the main exam's days (the sample's two Final FRCA days), and a way to the
 * exam month and back.
 */
export function ExamDaysCard({
  exams,
  isShowingExamMonth,
  onShowExamMonth,
  onBack,
}: {
  exams: CalendarExams;
  isShowingExamMonth: boolean;
  onShowExamMonth: () => void;
  onBack: () => void;
}) {
  const t = useTranslations('Calendar.examDays');
  const target = nextExamDay(exams, today());
  const daysLeft = daysBetween(today(), target);
  return (
    <section aria-labelledby="calendar-exam-days" className={SIDE_CARD}>
      <h2 id="calendar-exam-days" className={CARD_TITLE}>
        {t('title')}
      </h2>
      <ul className="flex flex-col gap-3">
        {exams.days.map((day) => (
          <li key={day.id} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 flex-col">
              <span className="text-caption text-fg-secondary">
                {day.time
                  ? t('when', { date: preferredDate(day.date), time: formatClock(day.time) })
                  : preferredDate(day.date)}
              </span>
              <span className="text-body-sm font-medium text-fg">
                {t('name', { exam: exams.name, number: day.number })}
              </span>
            </span>
            <ExamBadge />
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={isShowingExamMonth ? onBack : onShowExamMonth}
        className={LINK_BUTTON}
      >
        {isShowingExamMonth
          ? t('back', { month: monthLabel(today()) })
          : daysLeft > 0
            ? t('see', { month: monthLabel(target), days: daysLeft })
            : t('seeMonth', { month: monthLabel(target) })}
      </button>
    </section>
  );
}

/** "Coming up & recent": the next sessions and the latest past ones, each opens its details. */
export function ComingUpCard({
  events,
  onSelect,
}: {
  events: readonly CalendarEvent[];
  onSelect: (event: CalendarEvent, anchor: HTMLElement) => void;
}) {
  const t = useTranslations('Calendar.comingUp');
  return (
    <section aria-labelledby="calendar-coming-up" className={SIDE_CARD}>
      <h2 id="calendar-coming-up" className={CARD_TITLE}>
        {t('title')}
      </h2>
      {events.length === 0 ? (
        <p className="text-body-sm text-fg-secondary">{t('none')}</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {events.map((event) => (
            <li key={event.id}>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={(clickEvent) => onSelect(event, clickEvent.currentTarget)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="text-caption text-fg-secondary">
                    {whenOf(event.date, formatClock(event.start), t)}
                  </span>
                  <span
                    className={cn(
                      'text-body-sm font-medium text-fg',
                      event.status === 'cancelled' && 'line-through decoration-fg-tertiary',
                    )}
                  >
                    {t('item', { title: event.title, name: personOf(event.partnerId).name })}
                  </span>
                </span>
                <EventStatusBadge status={event.status} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type ComingUpTranslate = ReturnType<typeof useTranslations<'Calendar.comingUp'>>;

function whenOf(date: IsoDate, time: string, t: ComingUpTranslate): string {
  return date === today() ? t('today', { time }) : t('when', { date: shortDate(date), time });
}

/**
 * Google Calendar sync, from the real connection. Off: "Never miss a session" with Connect
 * ("Not available yet" while StudiPod can't connect it). Connected: the green status, when
 * it last synced, and Settings. Stopped: the red status with Reconnect.
 */
export function SyncCard({
  onConnect,
  onOpenSettings,
}: {
  onConnect: () => void;
  onOpenSettings: () => void;
}) {
  const t = useTranslations('Calendar.syncCard');
  const google = useGoogleSync();
  const syncedLine = useSyncedLine();
  const sync = google.status;

  if (sync === 'off') {
    return (
      <section
        aria-labelledby="calendar-sync"
        className={cn(SIDE_CARD, 'border-info-subtle bg-brand-soft')}
      >
        <h2 id="calendar-sync" className={CARD_TITLE}>
          {t('promoTitle')}
        </h2>
        <p className="text-body-sm text-fg-secondary">{t('promoBody')}</p>
        {google.isAvailable ? (
          <Button variant="secondary" size="sm" fullWidth onClick={onConnect} className="h-9">
            {t('connect')}
          </Button>
        ) : (
          <p className="text-body-sm font-medium text-fg-secondary">{t('unavailable')}</p>
        )}
      </section>
    );
  }

  const isStopped = sync === 'stopped';
  return (
    <section
      aria-labelledby="calendar-sync"
      className={cn(SIDE_CARD, 'animate-enter', isStopped && 'border-danger-subtle')}
    >
      <h2 id="calendar-sync" className={CARD_TITLE}>
        {t('title')}
      </h2>
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className={cn(
            'grid size-7 shrink-0 place-items-center rounded-full',
            isStopped ? 'bg-danger-bg text-icon-danger' : 'bg-success-bg text-icon-success',
          )}
        >
          <ShellIcon name={isStopped ? 'alert' : 'check'} size={14} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-sm font-medium text-fg">{t('google')}</span>
          {isStopped ? (
            <span className="text-caption text-danger-fg">
              {t('stopped')}{' '}
              <button
                type="button"
                onClick={onConnect}
                className="cursor-pointer rounded-sm font-medium underline-offset-2 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
              >
                {t('reconnect')}
              </button>
            </span>
          ) : (
            <span className="text-caption text-success-fg">
              {google.connection?.status === 'connected'
                ? syncedLine(google.connection)
                : t('connected')}
            </span>
          )}
        </span>
        {isStopped ? null : (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={t('settingsLabel')}
            className={LINK_BUTTON}
          >
            {t('settings')}
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * Your timezone (the saved region's), and a second one shown beside it in Week and Day:
 * saved to the account with the API, the sample's New York switch otherwise.
 */
export function TimezoneCard() {
  const t = useTranslations('Calendar.timezone');
  const zones = useCalendarTimezones();
  return (
    <section aria-labelledby="calendar-timezone" className={SIDE_CARD}>
      <h2 id="calendar-timezone" className={CARD_TITLE}>
        {t('title')}
      </h2>
      <p className="text-body-sm font-medium text-fg">
        {t('current', { name: zones.home.name, offset: zones.home.offset })}
      </p>
      <SecondTimezoneControl
        zones={zones}
        labelClassName="text-body-sm font-normal text-fg-secondary"
      />
    </section>
  );
}

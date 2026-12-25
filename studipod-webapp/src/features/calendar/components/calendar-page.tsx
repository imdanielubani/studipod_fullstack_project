'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';

import { PAGE_TITLE, PageIntroIcon } from '@/components/layout/page-intro';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SessionsSync } from '@/features/sessions/components/sessions-sync';
import { useSessionActions } from '@/features/sessions/components/use-session-actions';
import { useSessionsToday } from '@/features/sessions/components/use-sessions-today';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import { today } from '../lib/calendar-clock';
import { isSameMonth, monthLabel, weekOf, type IsoDate } from '../lib/calendar-dates';
import {
  buildEvents,
  comingUpAndRecent,
  hasEventsIn,
  type CalendarEvent,
} from '../lib/calendar-events';
import { nextExamDay, type CalendarExams } from '../lib/calendar-exams';
import { rangeLabels, stepDate } from '../lib/calendar-nav';
import { useCalendarStore } from '../lib/calendar-store';
import { useCalendarExams } from '../lib/use-calendar-exams';
import { useCalendarTimezones } from '../lib/use-calendar-timezones';
import { useGoogleSync } from '../lib/use-google-sync';
import {
  CALENDAR_ROUTES,
  CALENDAR_VIEWS,
  DEFAULT_VIEW,
  initialDateFor,
  type CalendarPreview,
  type CalendarView,
} from '../lib/sample-calendar';
import { CALENDAR_CARD } from './calendar-bits';
import {
  CalendarError,
  CalendarLoadingBody,
  NothingBooked,
  SyncStoppedBanner,
} from './calendar-states';
import { EventDetailsLayer, type OpenEvent } from './event-details';
import { MiniMonth } from './mini-month';
import { MonthGrid } from './month-grid';
import { PhoneCalendar } from './phone-calendar';
import { ComingUpCard, ExamDaysCard, SyncCard, TimezoneCard } from './side-cards';
import { useSyncFlow } from './sync-dialogs';
import { CALENDAR_SHORTCUTS, useCalendarShortcuts } from './use-calendar-shortcuts';
import { DAY_LAYOUT, TimeGrid, WEEK_LAYOUT } from './time-grid';

/** How long the sample "loading" lasts after Try again. */
const RETRY_LOADING_MS = 900;

/** Phones open on the month with its agenda, as designed. */
const PHONE_DEFAULT_VIEW: CalendarView = 'month';

export type LoadState = 'ready' | 'loading' | 'error';

type CalendarPageProps = {
  preview: CalendarPreview;
  /** Null when the address doesn't say: Week on tablet and desktop, Month on phones. */
  initialView: CalendarView | null;
  /** Null when the address doesn't say: today (or the empty preview's week). */
  initialDate: IsoDate | null;
};

/**
 * Calendar (design 18): Day, Week (default) and Month views of your sessions and exam days,
 * a session's details beside it, Google Calendar sync and a second timezone. Tablet and
 * desktop put the small month and the cards beside the calendar (below it until 1280px);
 * phones get their own layout (see PhoneCalendar). UI only, on the Sessions sample data.
 */
export function CalendarPage({ preview, initialView, initialDate }: CalendarPageProps) {
  const router = useRouter();
  const pathname = usePathname();
  const isWide = useMediaQuery(TABLET_UP);
  const [chosenView, setView] = useState<CalendarView | null>(initialView);
  const view = chosenView ?? (isWide ? DEFAULT_VIEW : PHONE_DEFAULT_VIEW);
  // Today follows the device's clock; the page re-renders as the minute changes.
  const clock = useSessionsToday();
  const [chosenDate, setDate] = useState<IsoDate | null>(initialDate);
  const date = chosenDate ?? initialDateFor(preview, null);
  const [loadState, setLoadState] = useState<LoadState>(() => initialLoadState(preview));
  const [open, setOpen] = useState<OpenEvent | null>(null);
  const applyPreview = useCalendarStore((state) => state.applyPreview);
  const upcoming = useSessionsStore((state) => state.upcoming);
  const history = useSessionsStore((state) => state.history);
  const sessionsStatus = useSessionsStore((state) => state.status);
  const retrySessions = useSessionsStore((state) => state.retry);
  // With the API, its loading and error states lead unless `?preview=` asks for one.
  const isLive = sessionsStatus !== 'sample' && preview === 'default';
  let shownLoadState = loadState;
  if (isLive && sessionsStatus === 'loading') shownLoadState = 'loading';
  else if (isLive && sessionsStatus === 'error') shownLoadState = 'error';
  const events = useMemo(
    () => buildEvents(upcoming, history),
    // The sample sessions move with the date (see calendar-clock).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [upcoming, history, clock.today],
  );
  const sync = useSyncFlow();
  const { onAction, dialogs } = useSessionActions();

  // The design's sync states start the page connected, or with sync stopped.
  useLayoutEffect(() => applyPreview(preview), [applyPreview, preview]);

  useEffect(() => {
    if (loadState !== 'loading' || preview === 'loading') return undefined;
    const done = window.setTimeout(() => setLoadState('ready'), RETRY_LOADING_MS);
    return () => window.clearTimeout(done);
  }, [loadState, preview]);

  const go = useCallback(
    (nextView: CalendarView, nextDate: IsoDate) => {
      setView(nextView);
      setDate(nextDate);
      setOpen(null);
      // Keep the view and date in the address so Back and a reload return to them.
      const query = new URLSearchParams();
      query.set('view', nextView);
      if (nextDate !== today()) query.set('date', nextDate);
      const search = query.toString();
      router.replace(`${pathname}${search ? `?${search}` : ''}` as typeof pathname, {
        scroll: false,
      });
    },
    [pathname, router],
  );

  useCalendarShortcuts(view, date, go);

  const select = useCallback((event: CalendarEvent, anchor: HTMLElement | null) => {
    setOpen((current) => (current?.event.id === event.id ? null : { event, anchor }));
  }, []);
  const close = useCallback(() => setOpen(null), []);

  const shared = {
    view,
    date,
    events,
    loadState: shownLoadState,
    selectedId: open?.event.id ?? null,
    go,
    onSelect: select,
    onRetry: () => (isLive && retrySessions ? retrySessions() : setLoadState('loading')),
    onConnect: sync.openConnect,
    onOpenSettings: sync.openSettings,
  };

  return (
    <>
      <SessionsSync />
      {isWide ? <WideCalendar {...shared} /> : <PhoneCalendar {...shared} />}
      <EventDetailsLayer open={open} onClose={close} onAction={onAction} />
      {dialogs}
      {sync.dialogs}
    </>
  );
}

function initialLoadState(preview: CalendarPreview): LoadState {
  if (preview === 'loading') return 'loading';
  if (preview === 'error') return 'error';
  return 'ready';
}

export type CalendarViewProps = {
  view: CalendarView;
  date: IsoDate;
  events: readonly CalendarEvent[];
  loadState: LoadState;
  selectedId: string | null;
  go: (view: CalendarView, date: IsoDate) => void;
  onSelect: (event: CalendarEvent, anchor: HTMLElement | null) => void;
  onRetry: () => void;
  onConnect: () => void;
  onOpenSettings: () => void;
};

function WideCalendar({
  view,
  date,
  events,
  loadState,
  selectedId,
  go,
  onSelect,
  onRetry,
  onConnect,
  onOpenSettings,
}: CalendarViewProps) {
  const t = useTranslations('Calendar');
  const syncStatus = useGoogleSync().status;
  const exams = useCalendarExams();
  const examDay = exams ? nextExamDay(exams, today()) : null;
  const isExamMonth = view === 'month' && examDay !== null && isSameMonth(date, examDay);
  // Connected: the sync settings. Off, or stopped: connect (again).
  const onSync = syncStatus === 'connected' ? onOpenSettings : onConnect;

  return (
    <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      <CalendarHeader view={view} date={date} go={go} onSync={onSync} />
      {syncStatus === 'stopped' ? <SyncStoppedBanner onReconnect={onConnect} /> : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section
          aria-label={t('calendarLabel')}
          className={cn(CALENDAR_CARD, 'flex min-w-0 flex-col gap-4 p-4 md:p-5')}
        >
          <div key={`${view}-${loadState}`} className="min-w-0 animate-enter">
            <CalendarBody
              view={view}
              date={date}
              events={events}
              loadState={loadState}
              selectedId={selectedId}
              onSelect={onSelect}
              onRetry={onRetry}
              onOpenDay={(day) => go('day', day)}
            />
          </div>
          <Footnote view={view} date={date} exams={exams} />
        </section>

        <aside
          aria-label={t('sideLabel')}
          className="grid items-start gap-5 md:grid-cols-2 xl:flex xl:flex-col xl:items-stretch"
        >
          <div className="flex flex-col gap-5 xl:contents">
            <div className={cn(CALENDAR_CARD, 'p-4 xl:order-1')}>
              <MiniMonth
                date={date}
                events={events}
                isWeekBanded={view === 'week'}
                onSelectDate={(day) => go(view, day)}
              />
            </div>
            <div className="xl:order-3">
              <ComingUpCard events={comingUpAndRecent(events)} onSelect={onSelect} />
            </div>
            <div className="xl:order-5">
              <TimezoneCard />
            </div>
          </div>
          <div className="flex flex-col gap-5 xl:contents">
            {exams && examDay ? (
              <div className="xl:order-2">
                <ExamDaysCard
                  exams={exams}
                  isShowingExamMonth={isExamMonth}
                  onShowExamMonth={() => go('month', examDay)}
                  onBack={() => go('month', today())}
                />
              </div>
            ) : null}
            <div className="xl:order-4">
              <SyncCard onConnect={onConnect} onOpenSettings={onOpenSettings} />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function CalendarHeader({
  view,
  date,
  go,
  onSync,
}: {
  view: CalendarView;
  date: IsoDate;
  go: (view: CalendarView, date: IsoDate) => void;
  onSync: () => void;
}) {
  const t = useTranslations('Calendar');
  const views = CALENDAR_VIEWS.map((value) => ({ value, label: t(`nav.${value}`) }));
  const labels = rangeLabels(view, date);

  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-3">
      <div className="mr-2 flex items-center gap-4">
        <PageIntroIcon icon="calendar" />
        <h1 className={cn(PAGE_TITLE, 'animate-rise motion-reduce:animate-none')}>{t('title')}</h1>
      </div>
      <div className="flex items-center gap-2">
        <NavButton
          icon="chev-left"
          label={t(`nav.previous.${view}`)}
          hint={t('nav.hint', { action: t(`nav.previous.${view}`), key: '←' })}
          shortcut={CALENDAR_SHORTCUTS.previous}
          onClick={() => go(view, stepDate(view, date, -1))}
        />
        <NavButton
          icon="chev-right"
          label={t(`nav.next.${view}`)}
          hint={t('nav.hint', { action: t(`nav.next.${view}`), key: '→' })}
          shortcut={CALENDAR_SHORTCUTS.next}
          onClick={() => go(view, stepDate(view, date, 1))}
        />
        <button
          type="button"
          title={t('nav.hint', { action: t('nav.today'), key: CALENDAR_SHORTCUTS.today })}
          aria-keyshortcuts={CALENDAR_SHORTCUTS.today}
          onClick={() => go(view, today())}
          className="h-9 cursor-pointer rounded-md border border-line-strong bg-surface px-3 text-body-md font-medium text-fg transition-[background-color,transform] duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.97]"
        >
          {t('nav.today')}
        </button>
      </div>
      <p aria-live="polite" className="text-body-lg font-semibold whitespace-nowrap text-fg">
        <span className="hidden xl:inline">{labels.long}</span>
        <span className="xl:hidden">{labels.short}</span>
      </p>

      <div className="ml-auto flex items-center gap-3">
        <SegmentedControl
          label={t('nav.viewsLabel')}
          options={views}
          value={view}
          onChange={(next) => go(next, date)}
          className="w-[204px]"
        />
        <button
          type="button"
          onClick={onSync}
          aria-label={t('sync.button')}
          className="flex h-10 cursor-pointer items-center gap-2 rounded-md border border-line-strong bg-surface px-2.5 text-body-md font-medium text-fg transition-[background-color,transform] duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.97] xl:px-4"
        >
          <ShellIcon name="refresh" size={18} />
          <span className="hidden xl:inline">{t('sync.button')}</span>
        </button>
      </div>
    </header>
  );
}

function NavButton({
  icon,
  label,
  hint,
  shortcut,
  onClick,
}: {
  icon: 'chev-left' | 'chev-right';
  label: string;
  /** The tooltip, with the key: "Next week (→)". */
  hint: string;
  shortcut: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={hint}
      aria-keyshortcuts={shortcut}
      className="grid size-9 cursor-pointer place-items-center rounded-md border border-line-strong bg-surface text-icon-strong transition-[background-color,transform] duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none active:scale-95"
    >
      <ShellIcon name={icon} size={16} />
    </button>
  );
}

function CalendarBody({
  view,
  date,
  events,
  loadState,
  selectedId,
  onSelect,
  onRetry,
  onOpenDay,
}: {
  view: CalendarView;
  date: IsoDate;
  events: readonly CalendarEvent[];
  loadState: LoadState;
  selectedId: string | null;
  onSelect: (event: CalendarEvent, anchor: HTMLElement | null) => void;
  onRetry: () => void;
  onOpenDay: (date: IsoDate) => void;
}) {
  const zones = useCalendarTimezones();

  if (loadState === 'loading') return <CalendarLoadingBody />;
  if (loadState === 'error') return <CalendarError onRetry={onRetry} />;

  if (view === 'month') {
    return (
      <MonthGrid
        date={date}
        events={events}
        selectedId={selectedId}
        onSelect={onSelect}
        onOpenDay={onOpenDay}
      />
    );
  }

  const days = view === 'week' ? weekOf(date) : [date];
  const isEmpty = !hasEventsIn(events, days);
  return (
    <TimeGrid
      days={days}
      events={events}
      layout={view === 'week' ? WEEK_LAYOUT : DAY_LAYOUT}
      variant={view}
      second={
        zones.isShowingSecond && zones.second
          ? {
              short: zones.second.short,
              homeShort: zones.home.short,
              differenceMinutes: zones.differenceOn(days[0] ?? date),
            }
          : null
      }
      selectedId={selectedId}
      onSelect={onSelect}
      overlay={isEmpty ? <NothingBooked isDay={view === 'day'} /> : undefined}
    />
  );
}

function Footnote({
  view,
  date,
  exams,
}: {
  view: CalendarView;
  date: IsoDate;
  exams: CalendarExams | null;
}) {
  const t = useTranslations('Calendar.grid');
  const { home, second, isShowingSecond } = useCalendarTimezones();
  const homeZone = { name: home.name, offset: home.offset };
  let text: ReactNode =
    isShowingSecond && second
      ? t('footnoteSecond', { ...homeZone, city: second.city, secondOffset: second.offset })
      : t('footnote', homeZone);
  if (view === 'month') text = t('monthFootnote');
  const examDay = exams ? nextExamDay(exams, today()) : null;
  if (view === 'month' && exams && examDay && isSameMonth(date, examDay)) {
    text = t.rich('examMonthFootnote', {
      exam: exams.name,
      month: monthLabel(examDay),
      link: (chunks) => (
        <Link href={CALENDAR_ROUTES.myExams} className="font-medium text-link hover:underline">
          {chunks}
        </Link>
      ),
    });
  }
  return <p className="text-caption text-fg-secondary">{text}</p>;
}

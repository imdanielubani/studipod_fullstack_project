'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';

import { SegmentedControl } from '@/components/ui/segmented-control';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { notify } from '@/components/ui/toast';
import { ActionMenu } from '@/features/messaging/components/action-menu';
import { personOf } from '@/features/sessions/lib/sample-sessions';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import { nowMinutes, today } from '../lib/calendar-clock';
import {
  dayOfMonth,
  isSameMonth,
  dayMonth,
  dayMonthYear,
  longDate,
  monthLabel,
  preferredDate,
  shortDate,
  shortWeekday,
  weekOf,
  type IsoDate,
} from '../lib/calendar-dates';
import { comingUpAndRecent, eventsOn, type CalendarEvent } from '../lib/calendar-events';
import { examDayOn, nextExamDay, type CalendarExams } from '../lib/calendar-exams';
import { useCalendarExams } from '../lib/use-calendar-exams';
import { useCalendarTimezones } from '../lib/use-calendar-timezones';
import { useGoogleSync } from '../lib/use-google-sync';
import { CALENDAR_ROUTES, CALENDAR_VIEWS, type ExamDay } from '../lib/sample-calendar';
import {
  CALENDAR_CARD,
  eventBarClass,
  EventStatusBadge,
  EventTitle,
  ExamBadge,
  OVERLINE,
} from './calendar-bits';
import { rangeLabels, stepDate } from '../lib/calendar-nav';
import type { CalendarViewProps } from './calendar-page';
import {
  CalendarError,
  CalendarLoadingPhone,
  NothingBooked,
  SyncStoppedBanner,
} from './calendar-states';
import { MiniMonth } from './mini-month';
import { TimeGrid, type TimeGridLayout } from './time-grid';

/** Phones: 07:00 to 23:00, 64px an hour (room for a session's three lines), in a card that scrolls. */
const PHONE_DAY_LAYOUT: TimeGridLayout = { startHour: 7, endHour: 23, hourHeight: 64 };

type MenuAction = 'today' | 'sync' | 'timezone';

/**
 * Calendar on phones (reached from More): Back and ⋯ in the top bar, Day, Week and Month.
 * Month is the big month with your exam days, the chosen day and Coming up & recent below;
 * Day is the week strip over a timeline; Week lists each day's sessions. Details open in a
 * bottom sheet.
 */
export function PhoneCalendar({
  view,
  date,
  events,
  loadState,
  selectedId,
  go,
  onSelect,
  onRetry,
  onConnect,
}: CalendarViewProps) {
  const t = useTranslations('Calendar');
  const router = useRouter();
  const syncStatus = useGoogleSync().status;
  const zones = useCalendarTimezones();
  const { isLive, isShowingSecond, setShowSecond, chooseSecond } = zones;

  const trailing = useMemo(() => {
    // The sample's switch flips here; with the API the zone is chosen on Sync calendar, and
    // hiding it saves none to the account.
    const toggleSecond = async () => {
      if (!isLive) return setShowSecond(!isShowingSecond);
      if (!isShowingSecond) return router.push(CALENDAR_ROUTES.sync);
      if (!(await chooseSecond(null))) {
        notify.error({
          title: t('timezone.saveFailedTitle'),
          description: t('timezone.saveFailedBody'),
          dismissLabel: t('toasts.dismiss'),
        });
      }
    };
    return (
      <PhoneMenu
        isSecondTimezoneOn={isShowingSecond}
        onSelect={(action) => {
          if (action === 'today') go(view, today());
          if (action === 'timezone') void toggleSecond();
        }}
      />
    );
  }, [go, view, isLive, isShowingSecond, setShowSecond, chooseSecond, router, t]);
  usePhonePageHeader({
    title: t('title'),
    backHref: SHELL_ROUTES.home,
    hasTabBar: true,
    trailing,
  });

  if (loadState === 'loading') return <CalendarLoadingPhone />;

  const views = CALENDAR_VIEWS.map((value) => ({ value, label: t(`nav.${value}`) }));
  return (
    <div className="flex min-w-0 flex-col gap-4 pb-4">
      <h1 className="sr-only">{t('title')}</h1>
      {syncStatus === 'stopped' ? <SyncStoppedBanner onReconnect={onConnect} /> : null}
      <SegmentedControl
        label={t('nav.viewsLabel')}
        options={views}
        value={view}
        onChange={(next) => go(next, date)}
        className="w-full"
      />
      {loadState === 'error' ? (
        <div className={cn(CALENDAR_CARD, 'flex flex-col')}>
          <CalendarError onRetry={onRetry} />
        </div>
      ) : (
        <div key={view} className="flex min-w-0 animate-enter flex-col gap-4">
          {view === 'month' ? (
            <PhoneMonth date={date} events={events} go={go} onSelect={onSelect} />
          ) : null}
          {view === 'week' ? (
            <PhoneWeek date={date} events={events} go={go} onSelect={onSelect} />
          ) : null}
          {view === 'day' ? (
            <PhoneDay
              date={date}
              events={events}
              selectedId={selectedId}
              go={go}
              onSelect={onSelect}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function PhoneMenu({
  isSecondTimezoneOn,
  onSelect,
}: {
  isSecondTimezoneOn: boolean;
  onSelect: (action: MenuAction) => void;
}) {
  const t = useTranslations('Calendar.phone');
  const router = useRouter();
  return (
    <ActionMenu<MenuAction | 'syncLink'>
      label={t('menuLabel')}
      title={t('menuTitle')}
      items={[
        { id: 'today', label: t('goToday'), icon: 'calendar' },
        { id: 'syncLink', label: t('syncCalendar'), icon: 'refresh' },
        {
          id: 'timezone',
          label: isSecondTimezoneOn ? t('hideSecond') : t('showSecond'),
          icon: 'clock',
        },
      ]}
      onSelect={(action) => {
        if (action === 'syncLink') {
          router.push(CALENDAR_ROUTES.sync);
          return;
        }
        onSelect(action);
      }}
      triggerClassName="grid size-11 place-items-center rounded-md text-icon-strong"
    />
  );
}

type PhoneViewProps = {
  date: IsoDate;
  events: readonly CalendarEvent[];
  go: CalendarViewProps['go'];
  onSelect: CalendarViewProps['onSelect'];
};

function PhoneMonth({ date, events, go, onSelect }: PhoneViewProps) {
  const t = useTranslations('Calendar.phone');
  const exams = useCalendarExams();
  const examDay = exams ? nextExamDay(exams, today()) : null;
  const isExamMonth = exams !== null && examDay !== null && isSameMonth(date, examDay);
  const onDay = eventsOn(events, date);

  return (
    <>
      <div className={cn(CALENDAR_CARD, 'p-3')}>
        <MiniMonth
          size="large"
          date={date}
          events={events}
          isWeekBanded={false}
          onSelectDate={(day) => go('month', day)}
          onMonthChange={(first) => go('month', isSameMonth(first, today()) ? today() : first)}
        />
      </div>

      {isExamMonth ? (
        <>
          <PhoneSection heading={t('examMonthHeading', { exam: exams.name })}>
            {exams.days.map((day) => (
              <ExamDayCard key={day.id} day={day} />
            ))}
          </PhoneSection>
          <p className="text-caption text-fg-secondary">{t('examMonthFootnote')}</p>
          <PhoneLinkButton icon="refresh" onClick={() => go('month', today())}>
            {t('backTo', { month: monthLabel(today()) })}
          </PhoneLinkButton>
        </>
      ) : (
        <>
          {exams && examDay ? (
            <PhoneSection heading={t('examDaysHeading')}>
              <button
                type="button"
                onClick={() => go('month', examDay)}
                className={cn(PHONE_CARD, 'cursor-pointer')}
              >
                <span aria-hidden className="w-1 self-stretch rounded-full bg-danger-fg" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-body-md font-medium text-fg">
                    {t('examDaysSummary', { exam: exams.name })}
                  </span>
                  <span className="text-caption text-fg-secondary">{examDaysLine(exams)}</span>
                </span>
                <ExamBadge />
              </button>
            </PhoneSection>
          ) : null}
          <PhoneSection heading={longDate(date)}>
            {onDay.length === 0 ? (
              <p className="text-body-sm text-fg-secondary">{t('nothingOnDay')}</p>
            ) : (
              onDay.map((event) => (
                <EventCard
                  key={event.id}
                  event={event}
                  line={t('dayLine', {
                    start: formatClock(event.start),
                    end: formatClock(event.end),
                    name: personOf(event.partnerId).name,
                  })}
                  onSelect={onSelect}
                />
              ))
            )}
          </PhoneSection>
          <PhoneSection heading={t('comingUp')}>
            {comingUpAndRecent(events).map((event) => (
              <EventCard
                key={event.id}
                event={event}
                line={t('eventLine', {
                  date: event.date === today() ? t('today') : shortDate(event.date),
                  time: formatClock(event.start),
                  name: personOf(event.partnerId).name,
                })}
                onSelect={onSelect}
              />
            ))}
          </PhoneSection>
          <Link
            href={CALENDAR_ROUTES.sync}
            className="-mx-1 flex min-h-11 items-center gap-2 self-start rounded-sm px-1 text-body-md font-medium text-link focus-visible:shadow-focus focus-visible:outline-none"
          >
            <ShellIcon name="refresh" size={18} />
            {t('syncCalendar')}
          </Link>
        </>
      )}
    </>
  );
}

/** "15 Sep 2027 (morning) · 16 Sep (1:30 PM)": the first day with its year, then the rest. */
function examDaysLine(exams: CalendarExams): string {
  return exams.days
    .map((day, index) => {
      const date = index === 0 ? dayMonthYear(day.date) : dayMonth(day.date);
      return day.time ? `${date} (${examTimeWords(day.time)})` : date;
    })
    .join(' · ');
}

/** "morning" mid-sentence, or a start time as "1:30 PM". */
function examTimeWords(time: string): string {
  const clock = formatClock(time);
  return clock === time ? time.toLowerCase() : clock;
}

function PhoneWeek({ date, events, go, onSelect }: PhoneViewProps) {
  const t = useTranslations('Calendar');
  const exams = useCalendarExams();
  const labels = rangeLabels('week', date);
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <PhoneArrow
          icon="chev-left"
          label={t('nav.previous.week')}
          onClick={() => go('week', stepDate('week', date, -1))}
        />
        <p aria-live="polite" className="text-body-lg font-semibold text-fg">
          {labels.short}
        </p>
        <PhoneArrow
          icon="chev-right"
          label={t('nav.next.week')}
          onClick={() => go('week', stepDate('week', date, 1))}
        />
      </div>
      {weekOf(date).map((day) => {
        const onDay = eventsOn(events, day);
        const examDay = examDayOn(exams, day);
        return (
          <PhoneSection key={day} heading={longDate(day)} isToday={day === today()}>
            {examDay ? <ExamDayCard day={examDay} /> : null}
            {onDay.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                line={t('phone.dayLine', {
                  start: formatClock(event.start),
                  end: formatClock(event.end),
                  name: personOf(event.partnerId).name,
                })}
                onSelect={onSelect}
              />
            ))}
            {onDay.length === 0 && !examDay ? (
              <p className="text-body-sm text-fg-tertiary">{t('phone.weekNothing')}</p>
            ) : null}
          </PhoneSection>
        );
      })}
    </>
  );
}

function PhoneDay({
  date,
  events,
  selectedId,
  go,
  onSelect,
}: PhoneViewProps & { selectedId: string | null }) {
  const t = useTranslations('Calendar');
  const scrollRef = useRef<HTMLDivElement>(null);
  const onDay = eventsOn(events, date);

  // Open on the part of the day that matters: now for today, else the first session.
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const first = onDay[0]?.startMinutes ?? 9 * 60;
    const focus = date === today() ? nowMinutes() : first;
    const top =
      ((focus - PHONE_DAY_LAYOUT.startHour * 60) / 60 - 0.75) * PHONE_DAY_LAYOUT.hourHeight;
    box.scrollTop = Math.max(0, top);
    // Only when the day changes, not as sessions update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  return (
    <>
      <div role="group" aria-label={t('phone.weekStrip')} className="grid grid-cols-7 gap-1.5">
        {weekOf(date).map((day) => {
          const isSelected = day === date;
          return (
            <button
              key={day}
              type="button"
              onClick={() => go('day', day)}
              aria-pressed={isSelected}
              aria-label={longDate(day)}
              aria-current={day === today() ? 'date' : undefined}
              className={cn(
                'flex h-14 cursor-pointer flex-col items-center justify-center rounded-xl border text-body-lg font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:scale-95',
                isSelected
                  ? 'border-action-primary bg-action-primary text-on-brand'
                  : 'border-line bg-surface text-fg',
              )}
            >
              <span
                className={cn('text-caption', isSelected ? 'text-on-brand' : 'text-fg-secondary')}
              >
                {shortWeekday(day).charAt(0)}
              </span>
              {dayOfMonth(day)}
            </button>
          );
        })}
      </div>
      <div
        ref={scrollRef}
        className={cn(CALENDAR_CARD, 'relative max-h-[460px] overflow-y-auto px-3 pt-2 pb-3')}
      >
        <TimeGrid
          days={[date]}
          events={events}
          layout={PHONE_DAY_LAYOUT}
          variant="day"
          second={null}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      </div>
      {onDay.length === 0 ? (
        <div className="flex justify-center">
          <NothingBooked isDay />
        </div>
      ) : null}
      <p className="text-caption text-fg-secondary">{t('phone.tapHint')}</p>
    </>
  );
}

const PHONE_CARD = cn(
  CALENDAR_CARD,
  'flex w-full items-center gap-3 p-3 text-left transition-[background-color,transform] duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.99]',
);

function EventCard({
  event,
  line,
  onSelect,
}: {
  event: CalendarEvent;
  line: string;
  onSelect: CalendarViewProps['onSelect'];
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={(clickEvent) => onSelect(event, clickEvent.currentTarget)}
      className={cn(PHONE_CARD, 'cursor-pointer')}
    >
      <span
        aria-hidden
        className={cn('w-1 self-stretch rounded-full', eventBarClass(event.status))}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <EventTitle event={event} className="text-body-md font-medium text-fg" />
        <span className="truncate text-caption text-fg-secondary">{line}</span>
      </span>
      <EventStatusBadge status={event.status} />
    </button>
  );
}

function ExamDayCard({ day }: { day: ExamDay }) {
  const t = useTranslations('Calendar.phone');
  return (
    <div className={cn(CALENDAR_CARD, 'flex items-center gap-3 p-3')}>
      <span aria-hidden className="w-1 self-stretch rounded-full bg-danger-fg" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-md font-medium text-fg">
          {day.time
            ? t('examDayTitle', { number: day.number, time: formatClock(day.time) })
            : t('examDayTitleNoTime', { number: day.number })}
        </span>
        <span className="text-caption text-fg-secondary">{preferredDate(day.date)}</span>
      </span>
      <ExamBadge />
    </div>
  );
}

function PhoneSection({
  heading,
  isToday = false,
  children,
}: {
  heading: string;
  isToday?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className={cn(OVERLINE, 'pt-1', isToday && 'text-link')}>{heading}</h2>
      {children}
    </section>
  );
}

function PhoneLinkButton({
  icon,
  onClick,
  children,
}: {
  icon: 'refresh';
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-mx-1 flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-sm px-1 text-body-md font-medium text-link focus-visible:shadow-focus focus-visible:outline-none"
    >
      <ShellIcon name={icon} size={18} />
      {children}
    </button>
  );
}

function PhoneArrow({
  icon,
  label,
  onClick,
}: {
  icon: 'chev-left' | 'chev-right';
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid size-11 cursor-pointer place-items-center rounded-md border border-line-strong bg-surface text-icon-strong transition-[background-color,transform] duration-150 ease-out active:scale-95"
    >
      <ShellIcon name={icon} size={18} />
    </button>
  );
}

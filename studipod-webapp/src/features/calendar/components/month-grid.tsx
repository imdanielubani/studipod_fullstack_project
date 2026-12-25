'use client';

import { useTranslations } from 'next-intl';

import { personOf } from '@/features/sessions/lib/sample-sessions';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import { today } from '../lib/calendar-clock';
import {
  dayOfMonth,
  isSameMonth,
  longDate,
  monthGrid,
  shortDate,
  weekdaysInOrder,
  type IsoDate,
} from '../lib/calendar-dates';
import { eventsOn, isUpcoming, type CalendarEvent } from '../lib/calendar-events';
import { examDayOn } from '../lib/calendar-exams';
import { useCalendarExams } from '../lib/use-calendar-exams';
import { eventBlockClass, useEventLabel } from './calendar-bits';

/** Sessions shown in a day before "+1 more". */
const MAX_PILLS = 2;

type MonthGridProps = {
  date: IsoDate;
  events: readonly CalendarEvent[];
  selectedId: string | null;
  onSelect: (event: CalendarEvent, anchor: HTMLElement) => void;
  onOpenDay: (date: IsoDate) => void;
};

/**
 * Month view: six weeks from the first day of the week (Settings › Language & region; Monday
 * unless changed), days outside the month greyed. Each day lists its
 * sessions as pills (booked ones with their start time); exam days are red. Selecting a
 * day opens it in Day view, selecting a pill opens the session's details.
 */
export function MonthGrid({ date, events, selectedId, onSelect, onOpenDay }: MonthGridProps) {
  const t = useTranslations('Calendar');
  const label = useEventLabel();
  const exams = useCalendarExams();
  const days = monthGrid(date);

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[560px]">
        <div className="grid grid-cols-7" aria-hidden>
          {weekdaysInOrder().map((weekday) => (
            <span
              key={weekday}
              className="px-2 pb-2 text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-secondary uppercase"
            >
              {weekday}
            </span>
          ))}
        </div>
        <div className="grid enter-stagger grid-cols-7 gap-px overflow-hidden rounded-md border border-line bg-line">
          {days.map((day) => {
            const inMonth = isSameMonth(day, date);
            const isToday = day === today();
            const examDay = examDayOn(exams, day);
            const onDay = eventsOn(events, day);
            const hidden = onDay.length - MAX_PILLS;
            return (
              <div
                key={day}
                className={cn(
                  'relative flex min-h-[104px] flex-col gap-1 p-2',
                  inMonth ? 'bg-surface' : 'bg-subtle',
                  isToday && 'bg-brand-soft/60',
                  examDay && 'bg-danger-bg/50',
                )}
              >
                {/* The whole day opens it in Day view; the pills sit above it. */}
                <button
                  type="button"
                  onClick={() => onOpenDay(day)}
                  aria-label={t('grid.openDay', { date: longDate(day) })}
                  className="absolute inset-0 cursor-pointer transition-colors duration-150 ease-out hover:bg-subtle/60 focus-visible:z-10 focus-visible:shadow-focus focus-visible:outline-none"
                />
                <span
                  aria-current={isToday ? 'date' : undefined}
                  className={cn(
                    'pointer-events-none relative grid size-6 place-items-center rounded-full text-body-sm',
                    inMonth ? 'text-fg' : 'text-fg-tertiary',
                    isToday && 'bg-action-primary font-medium text-on-brand',
                    examDay && 'bg-danger-fg font-medium text-on-brand',
                  )}
                >
                  {dayOfMonth(day)}
                </span>
                {examDay ? (
                  <span className="pointer-events-none relative truncate rounded-sm border border-danger-subtle bg-danger-bg px-1.5 py-0.5 text-caption text-danger-fg">
                    {examDay.time
                      ? t('grid.examPill', {
                          exam: exams?.name ?? '',
                          time: formatClock(examDay.time),
                        })
                      : exams?.name}
                  </span>
                ) : null}
                {onDay.slice(0, MAX_PILLS).map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    aria-label={label(event, shortDate(day))}
                    aria-haspopup="dialog"
                    aria-expanded={selectedId === event.id}
                    onClick={(clickEvent) => onSelect(event, clickEvent.currentTarget)}
                    className={cn(
                      'relative block w-full min-w-0 cursor-pointer truncate rounded-sm px-1.5 py-0.5 text-left text-caption transition-[background-color,border-color,box-shadow] duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
                      eventBlockClass(event.status),
                      event.status === 'cancelled' && 'line-through',
                      selectedId === event.id && 'shadow-focus',
                    )}
                  >
                    {pillText(event, t)}
                  </button>
                ))}
                {hidden > 0 ? (
                  <span className="pointer-events-none relative text-caption text-fg-secondary">
                    {t('grid.more', { count: hidden })}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

type Translate = ReturnType<typeof useTranslations<'Calendar'>>;

/** "7:00 PM Pharmacology practice", "Physics", "10:00 AM Physics" struck, "Missed · Ben Turner". */
function pillText(event: CalendarEvent, t: Translate): string {
  if (event.status === 'missed') {
    return t('grid.missedPill', { name: personOf(event.partnerId).name });
  }
  if (isUpcoming(event) || event.status === 'cancelled') {
    return t('grid.timedPill', { time: formatClock(event.start), title: event.title });
  }
  return event.title;
}

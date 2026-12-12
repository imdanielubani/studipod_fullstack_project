'use client';

import { useTranslations } from 'next-intl';
import type { CSSProperties, ReactNode } from 'react';

import { personOf } from '@/features/sessions/lib/sample-sessions';
import { cn } from '@/lib/utilities/cn';

import {
  dayOfMonth,
  NOW_MINUTES,
  shortDate,
  shortWeekday,
  toClock,
  toMinutes,
  TODAY,
  type IsoDate,
} from '../lib/calendar-dates';
import { eventsOn, isUpcoming, type CalendarEvent } from '../lib/calendar-events';
import { EXAM_DAYS, SECOND_TIMEZONE, type BusyBlock } from '../lib/sample-calendar';
import { eventBlockClass, EventTitle, useEventLabel } from './calendar-bits';

export type TimeGridLayout = {
  startHour: number;
  endHour: number;
  hourHeight: number;
};

/** Week: 07:00 to 23:00, 44px an hour. Day: 08:00 to 23:00, 40px an hour (as designed). */
export const WEEK_LAYOUT: TimeGridLayout = { startHour: 7, endHour: 23, hourHeight: 44 };
export const DAY_LAYOUT: TimeGridLayout = { startHour: 8, endHour: 23, hourHeight: 40 };

type TimeGridProps = {
  days: readonly IsoDate[];
  events: readonly CalendarEvent[];
  busy: readonly BusyBlock[];
  layout: TimeGridLayout;
  variant: 'week' | 'day';
  showSecondTimezone: boolean;
  selectedId: string | null;
  onSelect: (event: CalendarEvent, anchor: HTMLElement) => void;
  /** Shown over the grid when nothing is booked ("Nothing booked this week"). */
  overlay?: ReactNode;
};

/**
 * Week and Day views: hours down the side, a column per day, sessions placed by their start
 * and end. Today's column is tinted and carries the red "now" line; Google busy times sit
 * behind as dashed blocks. With a second timezone, its hours run down the left in blue.
 */
export function TimeGrid({
  days,
  events,
  busy,
  layout,
  variant,
  showSecondTimezone,
  selectedId,
  onSelect,
  overlay,
}: TimeGridProps) {
  const t = useTranslations('Calendar.grid');
  const hours = Array.from(
    { length: layout.endHour - layout.startHour },
    (_, index) => layout.startHour + index,
  );
  const bodyHeight = hours.length * layout.hourHeight;
  const gutter = showSecondTimezone ? 'w-24' : 'w-14';
  const isWeek = variant === 'week';

  return (
    <div className="overflow-x-auto">
      <div className={cn(isWeek && 'min-w-[540px]')}>
        {isWeek ? (
          <div className="flex">
            <GutterHeading isVisible={showSecondTimezone} className={gutter} />
            {days.map((date) => (
              <DayHeading key={date} date={date} />
            ))}
          </div>
        ) : null}

        <div className="relative mt-2 flex" style={{ height: bodyHeight }}>
          <ol aria-label={t('hours')} className={cn('relative shrink-0', gutter)}>
            {hours.map((hour, index) => (
              <li
                key={hour}
                className="absolute inset-x-0 flex -translate-y-1/2 gap-2 pr-2 text-caption text-fg-secondary"
                style={{ top: index * layout.hourHeight }}
              >
                {showSecondTimezone ? (
                  <span className="w-10 text-link">
                    {toClock((hour + SECOND_TIMEZONE.offsetHours) * 60)}
                  </span>
                ) : null}
                <span className="ml-auto">{toClock(hour * 60)}</span>
              </li>
            ))}
          </ol>

          <div
            className="relative flex flex-1"
            style={{
              backgroundImage: 'linear-gradient(to bottom, var(--color-line) 1px, transparent 1px)',
              backgroundSize: `100% ${layout.hourHeight}px`,
            }}
          >
            {days.map((date) => (
              <DayColumn
                key={date}
                date={date}
                events={eventsOn(events, date)}
                busy={busy.filter((block) => block.date === date)}
                layout={layout}
                variant={variant}
                selectedId={selectedId}
                onSelect={onSelect}
              />
            ))}
            {overlay ? (
              <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center p-4">
                <div className="pointer-events-auto">{overlay}</div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function GutterHeading({ isVisible, className }: { isVisible: boolean; className: string }) {
  const t = useTranslations('Calendar.grid');
  return (
    <div className={cn('flex shrink-0 items-end gap-2 pr-2 pb-1 text-caption', className)}>
      {isVisible ? (
        <>
          <span className="w-10 text-link">{SECOND_TIMEZONE.short}</span>
          <span className="ml-auto text-fg-secondary">{t('homeShort')}</span>
        </>
      ) : null}
    </div>
  );
}

function DayHeading({ date }: { date: IsoDate }) {
  const t = useTranslations('Calendar.grid');
  const isToday = date === TODAY;
  const examDay = EXAM_DAYS.find((day) => day.date === date);
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-col items-center gap-1 rounded-t-md pt-2 pb-2',
        isToday && 'bg-subtle',
      )}
    >
      <span
        className={cn(
          'text-[11px] leading-4 font-semibold tracking-[0.88px] uppercase',
          isToday ? 'text-link' : 'text-fg-secondary',
        )}
      >
        {shortWeekday(date)}
      </span>
      <span
        aria-current={isToday ? 'date' : undefined}
        className={cn(
          'grid size-7 place-items-center rounded-full text-body-md font-medium',
          isToday ? 'bg-action-primary text-on-brand' : 'text-fg',
          examDay && !isToday && 'bg-danger-fg text-on-brand',
        )}
      >
        {dayOfMonth(date)}
      </span>
      {examDay ? (
        <span className="max-w-full truncate rounded-sm bg-danger-bg px-1.5 text-caption text-danger-fg">
          {t('examDay', { number: examDay.number })}
        </span>
      ) : null}
    </div>
  );
}

type DayColumnProps = {
  date: IsoDate;
  events: readonly CalendarEvent[];
  busy: readonly BusyBlock[];
  layout: TimeGridLayout;
  variant: 'week' | 'day';
  selectedId: string | null;
  onSelect: (event: CalendarEvent, anchor: HTMLElement) => void;
};

function positionOf(start: number, end: number, layout: TimeGridLayout): CSSProperties {
  const first = layout.startHour * 60;
  const last = layout.endHour * 60;
  const top = ((Math.max(start, first) - first) / 60) * layout.hourHeight;
  const bottom = ((Math.min(end, last) - first) / 60) * layout.hourHeight;
  return { top, height: Math.max(bottom - top, 22) };
}

/** Side by side when two sessions overlap: each gets a lane. */
function lanesOf(events: readonly CalendarEvent[]): Map<string, { lane: number; lanes: number }> {
  const result = new Map<string, { lane: number; lanes: number }>();
  const ends: number[] = [];
  for (const event of events) {
    const free = ends.findIndex((end) => end <= event.startMinutes);
    const lane = free === -1 ? ends.length : free;
    ends[lane] = event.endMinutes;
    result.set(event.id, { lane, lanes: 1 });
  }
  const lanes = Math.max(1, ends.length);
  for (const [id, value] of result) result.set(id, { ...value, lanes });
  return result;
}

function DayColumn({ date, events, busy, layout, variant, selectedId, onSelect }: DayColumnProps) {
  const t = useTranslations('Calendar');
  const label = useEventLabel();
  const isToday = date === TODAY;
  const isDay = variant === 'day';
  const lanes = lanesOf(events);
  const showsNow =
    isToday && NOW_MINUTES >= layout.startHour * 60 && NOW_MINUTES <= layout.endHour * 60;

  return (
    <div
      className={cn(
        'relative min-w-0 flex-1',
        !isDay && 'border-l border-line',
        !isDay && isToday && 'bg-subtle/70',
      )}
    >
      {busy.map((block) => (
        <div
          key={block.id}
          role="img"
          aria-label={t('grid.busyLabel', { start: block.start, end: block.end })}
          className="absolute inset-x-1 z-0 overflow-hidden rounded-md border border-dashed border-line-strong bg-subtle px-2 py-1 text-caption text-fg-secondary"
          style={positionOf(toMinutes(block.start), toMinutes(block.end), layout)}
        >
          <span className="block truncate font-medium">{t('grid.busy')}</span>
          <span className="block truncate text-fg-tertiary">{t('grid.fromGoogle')}</span>
        </div>
      ))}

      {events.map((event) => {
        const place = lanes.get(event.id) ?? { lane: 0, lanes: 1 };
        const width = 100 / place.lanes;
        const name = personOf(event.partnerId).name;
        return (
          <button
            key={event.id}
            type="button"
            aria-label={label(event, shortDate(date))}
            aria-haspopup="dialog"
            aria-expanded={selectedId === event.id}
            onClick={(clickEvent) => onSelect(event, clickEvent.currentTarget)}
            className={cn(
              'absolute z-10 flex animate-fade-in cursor-pointer flex-col overflow-hidden rounded-md px-2 py-1 text-left text-caption transition-[background-color,border-color,box-shadow] duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
              eventBlockClass(event.status),
              selectedId === event.id && 'shadow-focus',
              isDay && 'px-3 py-2',
            )}
            style={{
              ...positionOf(event.startMinutes, event.endMinutes, layout),
              left: isDay
                ? `calc(15% + ${place.lane * width * 0.82}%)`
                : `calc(${place.lane * width}% + 4px)`,
              width: isDay ? `${width * 0.82}%` : `calc(${width}% - 8px)`,
            }}
          >
            {isDay ? (
              <>
                <span className="truncate text-body-md font-medium">
                  {t('event.withName', { title: event.title, name })}
                </span>
                <span className="truncate">
                  {isUpcoming(event) && event.session
                    ? t('event.timesJoin', {
                        start: event.start,
                        end: event.end,
                        time: event.session.joinOpensAt,
                      })
                    : t('event.timesStatus', {
                        start: event.start,
                        end: event.end,
                        status: t(`status.${event.status}`),
                      })}
                </span>
              </>
            ) : (
              <>
                <EventTitle event={event} className="font-medium" />
                <span className="truncate opacity-90">
                  {isUpcoming(event)
                    ? name
                    : t('event.nameStatus', { name, status: t(`status.${event.status}`) })}
                </span>
              </>
            )}
          </button>
        );
      })}

      {showsNow ? <NowLine layout={layout} hasLabel={isDay} /> : null}
    </div>
  );
}

function NowLine({ layout, hasLabel }: { layout: TimeGridLayout; hasLabel: boolean }) {
  const t = useTranslations('Calendar.grid');
  const top = ((NOW_MINUTES - layout.startHour * 60) / 60) * layout.hourHeight;
  return (
    <div
      role="img"
      aria-label={t('now', { time: toClock(NOW_MINUTES) })}
      className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
      style={{ top: top - 1 }}
    >
      <span className="-ml-1 size-2 shrink-0 rounded-full bg-danger" />
      <span className="h-0.5 flex-1 bg-danger" />
      {hasLabel ? (
        <span className="rounded-full bg-danger px-1.5 text-caption font-medium text-on-brand">
          {toClock(NOW_MINUTES)}
        </span>
      ) : null}
    </div>
  );
}
